import ActivityKit
import AlarmKit
import SwiftUI
import WidgetKit

/// A snoozed prayer alarm on the lock screen and in the Dynamic Island:
/// when it rings again, and Stop. iOS draws the ringing alarm itself.
@available(iOS 26, *)
struct SnoozedAlarmActivity: Widget {
    private static let gold = Color(red: 0xD4 / 255, green: 0xB4 / 255, blue: 0x8C / 255)

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: AlarmAttributes<PrayerAlarmInfo>.self) { context in
            HStack(spacing: 12) {
                Image(systemName: "alarm.fill").font(.title2).foregroundStyle(Self.gold)
                VStack(alignment: .leading, spacing: 2) {
                    title(context.attributes).font(.subheadline)
                    countdown(context.state).font(.title.weight(.semibold))
                }
                Spacer(minLength: 8)
                stop(context)
            }
            .padding(16)
            .foregroundStyle(.white)
            .activityBackgroundTint(Color(red: 0x1A / 255, green: 0x1A / 255, blue: 0x1A / 255))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: "alarm.fill").font(.title2).foregroundStyle(Self.gold)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 2) {
                        title(context.attributes).font(.subheadline)
                        countdown(context.state).font(.title2.weight(.semibold)).multilineTextAlignment(.center)
                    }
                }
                DynamicIslandExpandedRegion(.trailing) { stop(context) }
            } compactLeading: {
                Image(systemName: "alarm.fill").foregroundStyle(Self.gold)
            } compactTrailing: {
                countdown(context.state).frame(maxWidth: 44).foregroundStyle(Self.gold)
            } minimal: {
                Image(systemName: "alarm.fill").foregroundStyle(Self.gold)
            }
            .keylineTint(Self.gold)
        }
    }

    private func title(_ attributes: AlarmAttributes<PrayerAlarmInfo>) -> some View {
        Text(attributes.presentation.alert.title).lineLimit(1).minimumScaleFactor(0.7)
    }

    @ViewBuilder
    private func countdown(_ state: AlarmPresentationState) -> some View {
        if case .countdown(let countdown) = state.mode {
            Text(timerInterval: Date.now...max(Date.now, countdown.fireDate), countsDown: true)
                .monospacedDigit()
                .lineLimit(1)
        }
    }

    private func stop(_ context: ActivityViewContext<AlarmAttributes<PrayerAlarmInfo>>) -> some View {
        Button(intent: StopSnoozedAlarm(alarm: context.state.alarmID)) {
            Text(context.attributes.metadata?.stop ?? "Stop").font(.subheadline.weight(.semibold))
        }
        .tint(Self.gold)
    }
}
