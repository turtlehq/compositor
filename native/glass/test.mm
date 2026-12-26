// Runs test/qml/tst_glass.qml. Unlike qmltestrunner, it never takes the keyboard from
// the app in front, and `mac` sends real Mac events.
#import <AppKit/AppKit.h>
#import <objc/runtime.h>

#include <QGuiApplication>
#include <QQmlContext>
#include <QQmlEngine>
#include <QQuickWindow>
#include <QTimer>
#include <QtQuickTest/quicktest.h>

// Only the app in front has a key window. This has Qt think that ours is one.
static void pretendKey(NSWindow *window) {
	Class type = object_getClass(window);
	class_replaceMethod(type, @selector(isKeyWindow), imp_implementationWithBlock(^BOOL(id) { return YES; }), "B@:");
	for (SEL name : {@selector(makeKeyWindow), @selector(becomeKeyWindow), @selector(resignKeyWindow)})
		class_replaceMethod(type, name, imp_implementationWithBlock(^(id) {}), "v@:");
	[NSNotificationCenter.defaultCenter postNotificationName:NSWindowDidBecomeKeyNotification object:window];
}

class Mac : public QObject {
	Q_OBJECT

public:
	Q_INVOKABLE void prepare(QQuickWindow *window) {
		m_page = (__bridge NSView *)reinterpret_cast<void *>(window->winId());
		pretendKey(m_page.window);
	}
	// At a place in the page, wherever that is on a panel.
	Q_INVOKABLE void click(double x, double y) {
		for (NSEventType type : {NSEventTypeLeftMouseDown, NSEventTypeLeftMouseUp})
			[m_page.window sendEvent:[NSEvent mouseEventWithType:type
				location:[m_page convertPoint:NSMakePoint(x, y) toView:nil]
				modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
				windowNumber:m_page.window.windowNumber context:nil eventNumber:0 clickCount:1 pressure:1]];
	}
	// Through the app's queue: Qt reads Escape in a text field from NSApp.currentEvent.
	Q_INVOKABLE void key(const QString &text, int code) {
		for (NSEventType type : {NSEventTypeKeyDown, NSEventTypeKeyUp})
			[NSApp postEvent:[NSEvent keyEventWithType:type location:NSZeroPoint
				modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
				windowNumber:m_page.window.windowNumber context:nil characters:text.toNSString()
				charactersIgnoringModifiers:text.toNSString() isARepeat:NO keyCode:code] atStart:NO];
	}

private:
	NSView *m_page = nil;
};

class Setup : public QObject {
	Q_OBJECT

public slots:
	void applicationAvailable() {
		[NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
		// A covered window isn't drawn, and the tests wait until it is.
		auto *raise = new QTimer(this);
		connect(raise, &QTimer::timeout, this, [raise] {
			for (NSWindow *window in NSApp.windows) {
				window.level = NSFloatingWindowLevel;
				if (window.visible) raise->stop();
			}
		});
		raise->start(20);
	}
	void qmlEngineAvailable(QQmlEngine *engine) { engine->rootContext()->setContextProperty("mac", new Mac); }
};

QUICK_TEST_MAIN_WITH_SETUP(glass, Setup)
#include "test.moc"
