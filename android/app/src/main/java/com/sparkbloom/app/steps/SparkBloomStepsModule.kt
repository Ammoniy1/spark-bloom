package com.sparkbloom.app.steps

import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * JS: NativeModules.SparkBloomSteps
 *   isAvailable(): Promise<boolean>            — установлен ли Health Connect
 *   requestPermission(): Promise<boolean>     — системный диалог доступа
 *   getDays(days): Promise<{date, steps, runSteps, distance}[]>
 *
 * Бег = шаги внутри тренировок «Бег» + записи шагов с темпом от 140 шагов/мин.
 */
class SparkBloomStepsModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val permissions = setOf(
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
    )

    override fun getName() = "SparkBloomSteps"

    private fun available() =
        HealthConnectClient.getSdkStatus(ctx) == HealthConnectClient.SDK_AVAILABLE

    private fun client() = HealthConnectClient.getOrCreate(ctx)

    @ReactMethod
    fun isAvailable(promise: Promise) = promise.resolve(available())

    @ReactMethod
    fun requestPermission(promise: Promise) {
        if (!available()) return promise.resolve(false)
        scope.launch {
            val granted = client().permissionController.getGrantedPermissions()
            if (granted.containsAll(permissions)) return@launch promise.resolve(true)
            val activity = ctx.currentActivity as? ComponentActivity
                ?: return@launch promise.resolve(false)
            UiThreadUtil.runOnUiThread {
                var launcher: ActivityResultLauncher<Set<String>>? = null
                launcher = activity.activityResultRegistry.register(
                    "sparkbloom-hc-${System.nanoTime()}",
                    PermissionController.createRequestPermissionResultContract(),
                ) { result ->
                    promise.resolve(result.containsAll(permissions))
                    launcher?.unregister()
                }
                launcher.launch(permissions)
            }
        }
    }

    @ReactMethod
    fun getDays(days: Double, promise: Promise) {
        if (!available()) return promise.reject("unavailable", "Health Connect is not installed")
        scope.launch {
            try {
                val c = client()
                if (!c.permissionController.getGrantedPermissions().containsAll(permissions)) {
                    return@launch promise.reject("denied", "No access to Health Connect")
                }
                val zone = ZoneId.systemDefault()
                val now = Instant.now()
                val out = Arguments.createArray()
                for (i in 0 until days.toInt().coerceIn(1, 30)) {
                    val date = LocalDate.now(zone).minusDays(i.toLong())
                    val start = date.atStartOfDay(zone).toInstant()
                    val end = minOf(date.plusDays(1).atStartOfDay(zone).toInstant(), now)
                    val total = c.aggregate(
                        AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(start, end)),
                    )[StepsRecord.COUNT_TOTAL] ?: 0L
                    val run = if (total > 0) runSteps(c, start, end) else 0L
                    out.pushMap(Arguments.createMap().apply {
                        putString("date", date.toString())
                        putDouble("steps", total.toDouble())
                        putDouble("runSteps", minOf(run, total).toDouble())
                        putDouble("distance", 0.0)
                    })
                }
                promise.resolve(out)
            } catch (e: Exception) {
                promise.reject("error", e.message, e)
            }
        }
    }

    private suspend fun runSteps(c: HealthConnectClient, start: Instant, end: Instant): Long {
        val range = TimeRangeFilter.between(start, end)
        // 1) шаги внутри тренировок «бег»
        val sessions = c.readRecords(ReadRecordsRequest(ExerciseSessionRecord::class, range)).records
            .filter {
                it.exerciseType == ExerciseSessionRecord.EXERCISE_TYPE_RUNNING ||
                    it.exerciseType == ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL
            }
        var run = 0L
        for (s in sessions) {
            run += c.aggregate(
                AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(s.startTime, s.endTime)),
            )[StepsRecord.COUNT_TOTAL] ?: 0L
        }
        // 2) короткие записи шагов с беговым темпом вне тренировок
        val records = c.readRecords(ReadRecordsRequest(StepsRecord::class, range)).records
        for (r in records) {
            val minutes = Duration.between(r.startTime, r.endTime).toMillis() / 60000.0
            if (minutes < 1.0 || minutes > 15.0) continue
            if (r.count / minutes < 140) continue
            val inSession = sessions.any { r.startTime < it.endTime && r.endTime > it.startTime }
            if (!inSession) run += r.count
        }
        return run
    }
}
