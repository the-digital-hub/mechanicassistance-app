import ActivityKit
import Foundation

/// What the order Live Activity carries. THIS FILE IS COMPILED TWICE: into the app (LiveActivityModule starts
/// the activity with it) and into the MALiveActivity widget extension (which draws it) — plugins/withLiveActivity.js
/// copies it there. Keep it free of anything the extension cannot import.
///
/// `ContentState` is the contract with notifications-service (src/live-activities/live-activity-rules.ts): the
/// server pushes `{ "status": ..., "updatedAt": <unix seconds> }` and nothing else, so keys and values must match.
/// Everything that is the same for the whole life of the activity (names, translated labels) lives in the attributes,
/// which the push cannot change — the app fills them in when it starts the activity.
public struct OrderActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        /// en_route | arrived | started | completed | canceled | redirected
        public var status: String
        public var updatedAt: Int

        public init(status: String, updatedAt: Int) {
            self.status = status
            self.updatedAt = updatedAt
        }
    }

    public var requestId: String
    /// The technician's first name, when known.
    public var counterpartName: String?
    /// Status -> text in the language of the phone, written by the app.
    public var labels: [String: String]

    public init(requestId: String, counterpartName: String?, labels: [String: String]) {
        self.requestId = requestId
        self.counterpartName = counterpartName
        self.labels = labels
    }
}
