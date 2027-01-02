#include "keychain.h"
#include "fileio.h"

#include <QDir>
#include <QFileInfo>
#include <QJsonDocument>
#include <QJsonObject>
#include <QProcess>
#include <QStandardPaths>
#include <QVariant>

#if defined(Q_OS_MACOS)
bool macKeychainRead(const QString &service, const QString &name, QString &out);
bool macKeychainWrite(const QString &service, const QString &name, const QString &value);
bool macKeychainRemove(const QString &service, const QString &name);
#elif defined(Q_OS_WIN)
bool winKeychainRead(const QString &service, const QString &name, QString &out);
bool winKeychainWrite(const QString &service, const QString &name, const QString &value);
bool winKeychainRemove(const QString &service, const QString &name);
#endif

namespace {

bool sessionBusReachable() {
	if (!qEnvironmentVariableIsEmpty("DBUS_SESSION_BUS_ADDRESS")) return true;
	const QString runtime = qEnvironmentVariable("XDG_RUNTIME_DIR");
	return !runtime.isEmpty() && QFileInfo::exists(runtime + QStringLiteral("/bus"));
}

bool libsecretAvailable() {
	return !QStandardPaths::findExecutable(QStringLiteral("secret-tool")).isEmpty() && sessionBusReachable();
}

bool runSecretTool(const QStringList &args, const QByteArray *stdinData, QByteArray *stdoutData, int *exitCode) {
	const QString tool = QStandardPaths::findExecutable(QStringLiteral("secret-tool"));
	if (tool.isEmpty()) return false;
	QProcess proc;
	proc.setProgram(tool);
	proc.setArguments(args);
	proc.start();
	if (!proc.waitForStarted(1500)) return false;
	if (stdinData && !stdinData->isEmpty()) proc.write(*stdinData);
	proc.closeWriteChannel();
	if (!proc.waitForFinished(4000)) {
		proc.kill();
		proc.waitForFinished(500);
		return false;
	}
	if (stdoutData) *stdoutData = proc.readAllStandardOutput();
	if (exitCode) *exitCode = proc.exitCode();
	return proc.exitStatus() == QProcess::NormalExit;
}

QString stripOneNewline(QByteArray value) {
	if (value.endsWith('\n')) value.chop(1);
	if (value.endsWith('\r')) value.chop(1);
	return QString::fromUtf8(value);
}

} // namespace

Keychain::Keychain(QString fallbackFile) : m_fallbackFile(std::move(fallbackFile)) {
	const QString forced = qEnvironmentVariable("TURTLE_KEYCHAIN_BACKEND").trimmed().toLower();
	if (forced == QStringLiteral("file")) {
		m_backend = Backend::File;
		return;
	}
#if defined(Q_OS_MACOS)
	if (forced.isEmpty() || forced == QStringLiteral("auto") || forced == QStringLiteral("macos") || forced == QStringLiteral("keychain")) {
		m_backend = Backend::Macos;
		return;
	}
#elif defined(Q_OS_WIN)
	if (forced.isEmpty() || forced == QStringLiteral("auto") || forced == QStringLiteral("windows") || forced == QStringLiteral("wincred")) {
		m_backend = Backend::Windows;
		return;
	}
#else
	if (forced == QStringLiteral("libsecret") || forced == QStringLiteral("secret-service")) {
		m_backend = libsecretAvailable() ? Backend::Libsecret : Backend::File;
		return;
	}
	if (forced.isEmpty() || forced == QStringLiteral("auto")) {
		m_backend = libsecretAvailable() ? Backend::Libsecret : Backend::File;
		return;
	}
#endif
	m_backend = Backend::File;
}

QString Keychain::backendName() const {
	switch (m_backend) {
	case Backend::Libsecret: return QStringLiteral("libsecret");
	case Backend::Macos: return QStringLiteral("macos-keychain");
	case Backend::Windows: return QStringLiteral("windows-credential-manager");
	case Backend::File: return QStringLiteral("file");
	}
	return QStringLiteral("file");
}

bool Keychain::available() const {
	if (m_backend == Backend::File) return true;
#if defined(Q_OS_MACOS)
	if (m_backend == Backend::Macos) return true;
#elif defined(Q_OS_WIN)
	if (m_backend == Backend::Windows) return true;
#else
	if (m_backend == Backend::Libsecret) return libsecretAvailable();
#endif
	return true;
}

QString Keychain::filePath() const {
	if (!m_fallbackFile.isEmpty()) return m_fallbackFile;
	return QDir::homePath() + QStringLiteral("/.local/share/trellis/secrets/keychain.json");
}

bool Keychain::fileRead(const QString &service, const QString &name, QString *value) const {
	bool ok = false;
	const QByteArray raw = runtimeReadFile(filePath(), &ok);
	if (!ok || raw.isEmpty()) return false;
	const QJsonDocument doc = QJsonDocument::fromJson(raw);
	if (!doc.isObject()) return false;
	const QJsonObject services = doc.object().value(QStringLiteral("secrets")).toObject();
	const QJsonObject entries = services.value(service).toObject();
	if (!entries.contains(name)) return false;
	if (value) *value = entries.value(name).toString();
	return true;
}

bool Keychain::fileWrite(const QString &service, const QString &name, const QString &value) {
	QJsonObject services;
	bool ok = false;
	const QByteArray raw = runtimeReadFile(filePath(), &ok);
	if (ok && !raw.isEmpty()) {
		const QJsonDocument doc = QJsonDocument::fromJson(raw);
		if (doc.isObject()) services = doc.object().value(QStringLiteral("secrets")).toObject();
	}
	QJsonObject entries = services.value(service).toObject();
	entries.insert(name, value);
	services.insert(service, entries);
	QJsonObject root;
	root.insert(QStringLiteral("version"), 1);
	root.insert(QStringLiteral("secrets"), services);
	return runtimeWriteFile(filePath(), QJsonDocument(root).toJson(QJsonDocument::Indented), 0600);
}

bool Keychain::fileRemove(const QString &service, const QString &name) {
	bool ok = false;
	const QByteArray raw = runtimeReadFile(filePath(), &ok);
	if (!ok || raw.isEmpty()) return true;
	const QJsonDocument doc = QJsonDocument::fromJson(raw);
	if (!doc.isObject()) return true;
	QJsonObject services = doc.object().value(QStringLiteral("secrets")).toObject();
	if (!services.contains(service)) return true;
	QJsonObject entries = services.value(service).toObject();
	if (!entries.contains(name)) return true;
	entries.remove(name);
	if (entries.isEmpty()) services.remove(service);
	else services.insert(service, entries);
	QJsonObject root;
	root.insert(QStringLiteral("version"), 1);
	root.insert(QStringLiteral("secrets"), services);
	return runtimeWriteFile(filePath(), QJsonDocument(root).toJson(QJsonDocument::Indented), 0600);
}

QString Keychain::read(const QString &service, const QString &name) const {
	if (service.isEmpty() || name.isEmpty()) return {};
#if defined(Q_OS_MACOS)
	if (m_backend == Backend::Macos) {
		QString out;
		if (macKeychainRead(service, name, out)) return out;
	} else
#elif defined(Q_OS_WIN)
	if (m_backend == Backend::Windows) {
		QString out;
		if (winKeychainRead(service, name, out)) return out;
	} else
#endif
	if (m_backend == Backend::Libsecret) {
		QByteArray out;
		int code = -1;
		if (runSecretTool({QStringLiteral("lookup"), QStringLiteral("service"), service, QStringLiteral("name"), name}, nullptr, &out, &code) && code == 0) {
			return stripOneNewline(out);
		}
	}
	QString fallback;
	if (fileRead(service, name, &fallback)) return fallback;
	return {};
}

bool Keychain::write(const QString &service, const QString &name, const QString &value) {
	if (service.isEmpty() || name.isEmpty()) return false;
#if defined(Q_OS_MACOS)
	if (m_backend == Backend::Macos) {
		if (macKeychainWrite(service, name, value)) return true;
	} else
#elif defined(Q_OS_WIN)
	if (m_backend == Backend::Windows) {
		if (winKeychainWrite(service, name, value)) return true;
	} else
#endif
	if (m_backend == Backend::Libsecret) {
		const QByteArray payload = value.toUtf8();
		int code = -1;
		if (runSecretTool(
				{QStringLiteral("store"), QStringLiteral("--label=turtle: ") + name, QStringLiteral("service"), service, QStringLiteral("name"), name},
				&payload,
				nullptr,
				&code) && code == 0) {
			return true;
		}
	}
	// Automatic fallback when the OS keystore is unavailable or locked.
	return fileWrite(service, name, value);
}

bool Keychain::remove(const QString &service, const QString &name) {
	if (service.isEmpty() || name.isEmpty()) return false;
	bool nativeOk = true;
#if defined(Q_OS_MACOS)
	if (m_backend == Backend::Macos) nativeOk = macKeychainRemove(service, name);
#elif defined(Q_OS_WIN)
	if (m_backend == Backend::Windows) nativeOk = winKeychainRemove(service, name);
#endif
	if (m_backend == Backend::Libsecret) {
		int code = -1;
		if (!runSecretTool({QStringLiteral("clear"), QStringLiteral("service"), service, QStringLiteral("name"), name}, nullptr, nullptr, &code) || code != 0) {
			nativeOk = false;
		}
	}
	const bool fileOk = fileRemove(service, name);
	return nativeOk || fileOk;
}
