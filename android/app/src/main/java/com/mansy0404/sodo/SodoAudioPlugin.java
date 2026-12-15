package com.mansy0404.sodo;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioPlaybackCaptureConfiguration;
import android.media.AudioRecord;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Captures audio played by other apps with Android's AudioPlaybackCapture.
 * PCM is sent to the WebView, which feeds it into the same AnalyserNode used by
 * the demo and file sources, so the fish behave identically in every mode.
 */
@CapacitorPlugin(
    name = "SodoAudio",
    permissions = {
        @Permission(
            alias = "audio",
            strings = { Manifest.permission.RECORD_AUDIO }
        )
    }
)
public class SodoAudioPlugin extends Plugin {

    static final int SAMPLE_RATE = 48000;
    private static final int CHUNK_SAMPLES = 2048;

    private MediaProjection projection;
    private MediaProjection.Callback projectionCallback;
    private AudioRecord recorder;
    private Thread captureThread;
    private volatile boolean capturing = false;
    private volatile boolean stopping = false;

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject ret = new JSObject();
        boolean supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q;
        ret.put("supported", supported);
        if (!supported) {
            ret.put("reason", "Android 10 or newer is needed to hear other apps.");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("Android 10 or newer is needed to hear other apps.");
            return;
        }

        // Android requires RECORD_AUDIO for AudioPlaybackCapture even though
        // sodo only listens to app playback, never the microphone.
        if (getPermissionState("audio") != PermissionState.GRANTED) {
            requestPermissionForAlias("audio", call, "audioPermission");
            return;
        }

        startCapture(call);
    }

    @PermissionCallback
    private void audioPermission(PluginCall call) {
        if (getPermissionState("audio") == PermissionState.GRANTED) {
            startCapture(call);
        } else {
            call.reject(
                "Microphone access is required by Android to capture app audio. sodo never records the microphone."
            );
        }
    }

    private void startCapture(PluginCall call) {
        // Replacing a running capture must not leave the old projection alive.
        stopCapture(false);

        MediaProjectionManager manager = (MediaProjectionManager) getContext()
            .getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (manager == null) {
            call.reject("This device cannot share its sound.");
            return;
        }

        // Android 14 requires a mediaProjection foreground service before the
        // app may call getMediaProjection(). The consent screen gives it time
        // to come up before the result arrives.
        try {
            AudioCaptureService.start(getContext());
            Intent intent = manager.createScreenCaptureIntent();
            startActivityForResult(call, intent, "projectionResult");
        } catch (Exception error) {
            AudioCaptureService.stop(getContext());
            call.reject("Android could not open the capture prompt.", error);
        }
    }

    @ActivityCallback
    private void projectionResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            AudioCaptureService.stop(getContext());
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            AudioCaptureService.stop(getContext());
            call.reject("Audio capture was cancelled.");
            return;
        }
        beginCapture(call, result, 0);
    }

    private void beginCapture(PluginCall call, ActivityResult result, int attempt) {
        // Android 14 rejects getMediaProjection until the mediaProjection
        // foreground service is actually running. Never sleep on the main
        // thread here: the service starts on this very thread, so a blocking
        // wait would deadlock. Post a short retry instead.
        if (!AudioCaptureService.isReady()) {
            if (attempt >= 40) {
                AudioCaptureService.stop(getContext());
                call.reject("The capture service did not start. Try again.");
                return;
            }
            new Handler(Looper.getMainLooper()).postDelayed(
                () -> beginCapture(call, result, attempt + 1),
                50
            );
            return;
        }

        try {
            MediaProjectionManager manager = (MediaProjectionManager) getContext()
                .getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            if (manager == null) {
                throw new IllegalStateException("No media projection service.");
            }
            projection = manager.getMediaProjection(
                result.getResultCode(),
                result.getData()
            );
            if (projection == null) {
                throw new IllegalStateException("Android did not start the capture.");
            }

            projectionCallback = new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    if (stopping) return;
                    stopCapture(false);
                    notifyStopped("Screen share ended. Tap play to listen again.");
                }
            };
            projection.registerCallback(projectionCallback, null);

            startRecording();

            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("sampleRate", SAMPLE_RATE);
            call.resolve(ret);
        } catch (Exception error) {
            stopCapture(false);
            AudioCaptureService.stop(getContext());
            call.reject(
                error.getMessage() == null
                    ? "Android could not hear this device."
                    : error.getMessage(),
                error
            );
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopCapture(false);
        call.resolve();
    }

    private void startRecording() throws Exception {
        AudioPlaybackCaptureConfiguration captureConfig =
            new AudioPlaybackCaptureConfiguration.Builder(projection)
                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                .addMatchingUsage(AudioAttributes.USAGE_GAME)
                .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                .build();

        AudioFormat format = new AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(SAMPLE_RATE)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
            .build();

        int minBuffer = AudioRecord.getMinBufferSize(
            SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        );
        int bufferSize = Math.max(minBuffer, CHUNK_SAMPLES * 2 * 4);

        recorder = new AudioRecord.Builder()
            .setAudioFormat(format)
            .setBufferSizeInBytes(bufferSize)
            .setAudioPlaybackCaptureConfig(captureConfig)
            .build();

        if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
            throw new IllegalStateException(
                "This device does not support playback capture."
            );
        }

        recorder.startRecording();
        capturing = true;
        captureThread = new Thread(this::captureLoop, "sodo-audio-capture");
        captureThread.start();
    }

    private void captureLoop() {
        short[] samples = new short[CHUNK_SAMPLES];
        byte[] bytes = new byte[CHUNK_SAMPLES * 2];

        while (capturing) {
            int read;
            try {
                read = recorder.read(samples, 0, samples.length);
            } catch (Exception error) {
                break;
            }
            if (!capturing) break;
            if (read <= 0) {
                if (read == AudioRecord.ERROR_DEAD_OBJECT) break;
                continue;
            }

            for (int i = 0; i < read; i++) {
                int value = samples[i];
                bytes[i * 2] = (byte) (value & 0xff);
                bytes[i * 2 + 1] = (byte) ((value >> 8) & 0xff);
            }

            String pcm = Base64.encodeToString(bytes, 0, read * 2, Base64.NO_WRAP);
            JSObject data = new JSObject();
            data.put("pcm", pcm);
            data.put("sampleRate", SAMPLE_RATE);

            getBridge().executeOnMainThread(() -> {
                if (capturing) notifyListeners("audio", data);
            });
        }

        if (capturing) {
            capturing = false;
            notifyStopped("Audio capture stopped. Tap play to listen again.");
        }
    }

    private void notifyStopped(String reason) {
        getBridge().executeOnMainThread(() -> {
            JSObject data = new JSObject();
            if (reason != null) data.put("reason", reason);
            notifyListeners("stopped", data);
        });
    }

    private void stopCapture(boolean notify) {
        stopping = true;
        capturing = false;

        if (recorder != null) {
            try {
                recorder.stop();
            } catch (Exception ignored) {
                // Already stopped.
            }
        }
        if (captureThread != null) {
            captureThread.interrupt();
            captureThread = null;
        }
        if (recorder != null) {
            try {
                recorder.release();
            } catch (Exception ignored) {
                // Already released.
            }
            recorder = null;
        }

        MediaProjection active = projection;
        projection = null;
        if (active != null) {
            try {
                active.unregisterCallback(projectionCallback);
            } catch (Exception ignored) {
                // Callback was never registered.
            }
            try {
                active.stop();
            } catch (Exception ignored) {
                // The system already ended it.
            }
        }
        projectionCallback = null;
        AudioCaptureService.stop(getContext());
        stopping = false;

        if (notify) {
            notifyStopped("Device sound stopped. Tap play to listen again.");
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopCapture(false);
        super.handleOnDestroy();
    }
}
