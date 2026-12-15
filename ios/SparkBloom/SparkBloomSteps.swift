import CoreMotion
import Foundation

/// JS: NativeModules.SparkBloomSteps
///   isAvailable(): Promise<boolean>
///   getDays(days: number): Promise<{ date: 'YYYY-MM-DD', steps, runSteps, distance }[]>
///
/// Источник — сопроцессор движения iPhone (CMPedometer + CMMotionActivity).
/// Не нужен HealthKit и платный аккаунт разработчика; история хранится 7 дней.
/// Бег = отрезки, которые CMMotionActivity пометил как running (уверенность не low).
@objc(SparkBloomSteps)
class SparkBloomSteps: NSObject {
  private let pedometer = CMPedometer()
  private let activity = CMMotionActivityManager()
  private let queue = OperationQueue()

  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc func isAvailable(_ resolve: @escaping RCTPromiseResolveBlock,
                         rejecter reject: @escaping RCTPromiseRejectBlock) {
    let status = CMPedometer.authorizationStatus()
    resolve(CMPedometer.isStepCountingAvailable() && status != .denied && status != .restricted)
  }

  @objc func getDays(_ days: NSNumber,
                     resolver resolve: @escaping RCTPromiseResolveBlock,
                     rejecter reject: @escaping RCTPromiseRejectBlock) {
    guard CMPedometer.isStepCountingAvailable() else {
      reject("unavailable", "Счётчик шагов недоступен на этом устройстве", nil)
      return
    }
    let cal = Calendar.current
    let now = Date()
    let n = max(1, min(days.intValue, 7))
    let todayStart = cal.startOfDay(for: now)

    var results = [[String: Any]](repeating: [:], count: n)
    var firstError: Error?
    let group = DispatchGroup()
    let lock = NSLock()

    for i in 0..<n {
      let start = cal.date(byAdding: .day, value: -i, to: todayStart)!
      let end = min(cal.date(byAdding: .day, value: 1, to: start)!, now)
      group.enter()
      dayStats(start: start, end: end) { stats, error in
        lock.lock()
        if let error = error, firstError == nil { firstError = error }
        var row = stats
        row["date"] = Self.iso(start, cal)
        results[i] = row
        lock.unlock()
        group.leave()
      }
    }

    group.notify(queue: .global()) {
      if let e = firstError as NSError?, e.domain == CMErrorDomain, e.code == Int(CMErrorMotionActivityNotAuthorized.rawValue) {
        reject("denied", "Нет доступа к «Движению и фитнесу»", e)
      } else {
        resolve(results)
      }
    }
  }

  /// Шаги за день + шаги в отрезках бега.
  private func dayStats(start: Date, end: Date, done: @escaping ([String: Any], Error?) -> Void) {
    pedometer.queryPedometerData(from: start, to: end) { [weak self] data, error in
      guard let self = self else { return }
      let steps = data?.numberOfSteps.intValue ?? 0
      let distance = data?.distance?.doubleValue ?? 0
      guard error == nil, steps > 0, CMMotionActivityManager.isActivityAvailable() else {
        done(["steps": steps, "runSteps": 0, "distance": distance], error)
        return
      }
      self.activity.queryActivityStarting(from: start, to: end, to: self.queue) { acts, _ in
        let runs = Self.runningIntervals(acts ?? [], end: end)
        if runs.isEmpty {
          done(["steps": steps, "runSteps": 0, "distance": distance], nil)
          return
        }
        var runSteps = 0
        let g = DispatchGroup()
        let l = NSLock()
        for (a, b) in runs {
          g.enter()
          self.pedometer.queryPedometerData(from: a, to: b) { d, _ in
            l.lock(); runSteps += d?.numberOfSteps.intValue ?? 0; l.unlock()
            g.leave()
          }
        }
        g.notify(queue: .global()) {
          done(["steps": steps, "runSteps": min(runSteps, steps), "distance": distance], nil)
        }
      }
    }
  }

  /// Склеивает подряд идущие отрезки бега в интервалы.
  private static func runningIntervals(_ acts: [CMMotionActivity], end: Date) -> [(Date, Date)] {
    var out: [(Date, Date)] = []
    var curStart: Date?
    for (i, a) in acts.enumerated() {
      let isRun = a.running && a.confidence != .low
      let next = i + 1 < acts.count ? acts[i + 1].startDate : end
      if isRun {
        if curStart == nil { curStart = a.startDate }
        if i + 1 == acts.count || !(acts[i + 1].running && acts[i + 1].confidence != .low) {
          out.append((curStart!, next))
          curStart = nil
        }
      }
    }
    return out
  }

  private static func iso(_ d: Date, _ cal: Calendar) -> String {
    let c = cal.dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
  }
}
