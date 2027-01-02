#import <AppKit/AppKit.h>

#include "haptic.h"

// macOS has no per-waveform Taptic Engine access like Linux FF_HAPTIC. The
// public API gives three patterns, so the waveforms fold onto them:
// press/release tick like a detent (alignment), deep is a generic click.
// `intensity` is ignored: AppKit has no amplitude control.
bool macHapticPulse(const QString &waveform) {
	@autoreleasepool {
		id<NSHapticFeedbackPerformer> performer = [NSHapticFeedbackManager defaultPerformer];
		if (!performer) return false;
		const NSHapticFeedbackPattern pattern =
			waveform == QLatin1String("deep")
				? NSHapticFeedbackPatternGeneric
				: NSHapticFeedbackPatternAlignment;
		[performer performFeedbackPattern:pattern performanceTime:NSHapticFeedbackPerformanceTimeNow];
		return true;
	}
}
