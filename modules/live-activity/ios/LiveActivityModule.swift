import ActivityKit
import ExpoModulesCore

/// ActivityKit bridge. One activity per request. The server updates it through APNs using the activity's own push
/// token, so the app's job is to start it and to hand every token ActivityKit gives to JS (`onPushToken`), which
/// registers it with notifications-service. Everything is best-effort: a person who turned Live Activities off in
/// Settings, or an activity that cannot start, must never break the app.
public class LiveActivityModule: Module {
  private var observed = Set<String>()

  public func definition() -> ModuleDefinition {
    Name("LiveActivity")

    Events("onPushToken")

    OnCreate {
      // After a relaunch the activities that were already on the lock screen are still ours: pick their tokens up again.
      for activity in Activity<OrderActivityAttributes>.activities {
        self.observe(activity)
      }
    }

    Function("isEnabled") { () -> Bool in
      return ActivityAuthorizationInfo().areActivitiesEnabled
    }

    AsyncFunction("start") { (requestId: String, counterpartName: String?, labels: [String: String], status: String, updatedAt: Int) -> Bool in
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
      let state = OrderActivityAttributes.ContentState(status: status, updatedAt: updatedAt)
      if let existing = Activity<OrderActivityAttributes>.activities.first(where: { $0.attributes.requestId == requestId }) {
        await existing.update(ActivityContent(state: state, staleDate: nil))
        self.observe(existing)
        return true
      }
      let attributes = OrderActivityAttributes(requestId: requestId, counterpartName: counterpartName, labels: labels)
      do {
        let activity = try Activity.request(
          attributes: attributes,
          content: ActivityContent(state: state, staleDate: nil),
          pushType: .token
        )
        self.observe(activity)
        return true
      } catch {
        return false
      }
    }

    AsyncFunction("update") { (requestId: String, status: String, updatedAt: Int) -> Bool in
      guard let activity = Activity<OrderActivityAttributes>.activities.first(where: { $0.attributes.requestId == requestId }) else { return false }
      await activity.update(ActivityContent(state: OrderActivityAttributes.ContentState(status: status, updatedAt: updatedAt), staleDate: nil))
      return true
    }

    AsyncFunction("end") { (requestId: String) -> Bool in
      guard let activity = Activity<OrderActivityAttributes>.activities.first(where: { $0.attributes.requestId == requestId }) else { return false }
      await activity.end(nil, dismissalPolicy: .immediate)
      return true
    }

    Function("activeRequestIds") { () -> [String] in
      return Activity<OrderActivityAttributes>.activities.map { $0.attributes.requestId }
    }
  }

  /// Sends the current token (if any) and every later one to JS. A token can change while the activity lives.
  private func observe(_ activity: Activity<OrderActivityAttributes>) {
    let requestId = activity.attributes.requestId
    if observed.contains(activity.id) { return }
    observed.insert(activity.id)
    Task {
      for await data in activity.pushTokenUpdates {
        let token = data.map { String(format: "%02x", $0) }.joined()
        self.sendEvent("onPushToken", ["requestId": requestId, "token": token])
      }
    }
    Task {
      for await state in activity.activityStateUpdates {
        if state == .ended || state == .dismissed {
          self.observed.remove(activity.id)
          break
        }
      }
    }
  }
}
