#include <QCoreApplication>
#include <QGuiApplication>
#include <QQmlApplicationEngine>

#ifdef Q_OS_ANDROID
#include <QJniObject>

// Arguments sent at launch (`am start ... -e args "--bench"`), which Qt itself
// ignores in release builds.
static QList<QByteArray> launchArguments()
{
    const QJniObject activity(QNativeInterface::QAndroidApplication::context());
    const QJniObject intent = activity.callObjectMethod("getIntent", "()Landroid/content/Intent;");
    if (!intent.isValid())
        return {};
    const QJniObject args = intent.callObjectMethod(
        "getStringExtra", "(Ljava/lang/String;)Ljava/lang/String;",
        QJniObject::fromString("args").object<jstring>());
    return args.isValid() ? args.toString().toUtf8().simplified().split(' ') : QList<QByteArray>();
}
#else
// Everywhere else they arrive in argv.
static QList<QByteArray> launchArguments() { return {}; }
#endif

int main(int argc, char *argv[])
{
    static QList<QByteArray> extra = launchArguments();
    static QList<char *> all(argv, argv + argc);
    for (QByteArray &arg : extra)
        if (!arg.isEmpty())
            all.append(arg.data());
    static int count = all.size();
    all.append(nullptr);

    QGuiApplication app(count, all.data());
    QQmlApplicationEngine engine;
    QObject::connect(&engine, &QQmlApplicationEngine::objectCreationFailed, &app,
                     [] { QCoreApplication::exit(1); }, Qt::QueuedConnection);
    engine.load(QUrl("qrc:/examples/agent/main.qml"));
    return app.exec();
}
