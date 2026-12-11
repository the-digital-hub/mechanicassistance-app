import ActivityKit
import SwiftUI
import WidgetKit

// The card on the lock screen and in the Dynamic Island for a confirmed request. Compiled in the MALiveActivity widget
// extension together with OrderActivityAttributes.swift. It only draws: text comes from `attributes.labels`
// (translated by the app), the state from the pushes of notifications-service.

private let steps = ["en_route", "arrived", "started", "completed"]

// Same numbering as the in-app card (MA-634): step 1 is "confirmed", which has no Live Activity state of its own.
private let totalSteps = steps.count + 1

private func stepIndex(_ status: String) -> Int {
    return (steps.firstIndex(of: status) ?? 0) + 2
}

private func statusColor(_ status: String) -> Color {
    switch status {
    case "completed": return Color(red: 0.055, green: 0.541, blue: 0.373)
    case "canceled", "redirected": return Color(red: 0.851, green: 0.212, blue: 0.212)
    default: return Color(red: 0.118, green: 0.337, blue: 0.890)
    }
}

private func statusSymbol(_ status: String) -> String {
    switch status {
    case "en_route": return "car.fill"
    case "arrived": return "mappin.circle.fill"
    case "started": return "wrench.and.screwdriver.fill"
    case "completed": return "checkmark.circle.fill"
    default: return "xmark.circle.fill"
    }
}

private func statusLabel(_ context: ActivityViewContext<OrderActivityAttributes>) -> String {
    return context.attributes.labels[context.state.status] ?? context.state.status
}

private func stepText(_ context: ActivityViewContext<OrderActivityAttributes>) -> String {
    let template = context.attributes.labels["step"] ?? "%1$d / %2$d"
    return template
        .replacingOccurrences(of: "%1$d", with: String(stepIndex(context.state.status)))
        .replacingOccurrences(of: "%2$d", with: String(totalSteps))
}

private struct StepBar: View {
    let status: String
    var body: some View {
        HStack(spacing: 4) {
            ForEach(1...totalSteps, id: \.self) { i in
                Capsule()
                    .fill(i <= stepIndex(status) ? statusColor(status) : Color.gray.opacity(0.3))
                    .frame(height: 5)
            }
        }
    }
}

private struct LockScreenView: View {
    let context: ActivityViewContext<OrderActivityAttributes>
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: statusSymbol(context.state.status))
                    .font(.title2)
                    .foregroundColor(statusColor(context.state.status))
                VStack(alignment: .leading, spacing: 2) {
                    Text(statusLabel(context)).font(.headline)
                    if let name = context.attributes.counterpartName, !name.isEmpty {
                        Text(name).font(.subheadline).foregroundColor(.secondary)
                    }
                }
                Spacer()
                Text(stepText(context)).font(.caption).foregroundColor(.secondary)
            }
            StepBar(status: context.state.status)
        }
        .padding(16)
        .activityBackgroundTint(Color(.systemBackground))
    }
}

struct OrderLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: OrderActivityAttributes.self) { context in
            LockScreenView(context: context)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: statusSymbol(context.state.status))
                        .font(.title2)
                        .foregroundColor(statusColor(context.state.status))
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(statusLabel(context)).font(.headline)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(stepText(context)).font(.caption)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    StepBar(status: context.state.status)
                }
            } compactLeading: {
                Image(systemName: statusSymbol(context.state.status))
                    .foregroundColor(statusColor(context.state.status))
            } compactTrailing: {
                Text("\(stepIndex(context.state.status))/\(totalSteps)").font(.caption)
            } minimal: {
                Image(systemName: statusSymbol(context.state.status))
                    .foregroundColor(statusColor(context.state.status))
            }
        }
    }
}

@main
struct MALiveActivityBundle: WidgetBundle {
    var body: some Widget {
        OrderLiveActivity()
    }
}
