#include "runtime.h"

#include "fileio.h"
#include "paths.h"

#include <QByteArray>
#include <QFile>
#include <QFileInfo>
#include <QRandomGenerator>
#include <QtGlobal>

Runtime::Runtime(QObject *parent)
	: QObject(parent)
	, m_paths(resolveRuntimePaths())
	, m_keychain(m_paths.value(QStringLiteral("secretFile")).toString()) {
	connect(&m_services, &ServiceSupervisor::serviceStateChanged, this, &Runtime::serviceStateChanged);
	connect(&m_services, &ServiceSupervisor::serviceHealthChanged, this, &Runtime::serviceHealthChanged);
	connect(&m_services, &ServiceSupervisor::serviceLog, this, &Runtime::serviceLog);
}

void Runtime::setError(const QString &message) {
	if (m_lastError == message) return;
	m_lastError = message;
	emit lastErrorChanged();
}

QString Runtime::platform() const {
	return runtimePlatformName();
}

QString Runtime::env(const QString &name) const {
	if (name.isEmpty()) return {};
	return qEnvironmentVariable(name.toUtf8().constData());
}

QVariantMap Runtime::resolvePaths() const {
	return resolveRuntimePaths();
}

QVariantMap Runtime::resolvePaths(const QVariantMap &overrides) const {
	return resolveRuntimePaths(overrides);
}

bool Runtime::ensureDir(const QString &path) {
	return ensureDir(path, 0700);
}

bool Runtime::ensureDir(const QString &path, int mode) {
	QString error;
	if (!runtimeEnsureDir(path, mode, &error)) {
		setError(error);
		return false;
	}
	setError(QString());
	return true;
}

bool Runtime::writeFile(const QString &path, const QString &data) {
	return writeFile(path, data, 0600);
}

bool Runtime::writeFile(const QString &path, const QString &data, int mode) {
	QString error;
	if (!runtimeWriteFile(path, data.toUtf8(), mode, &error)) {
		setError(error);
		return false;
	}
	setError(QString());
	return true;
}

QString Runtime::readFile(const QString &path) const {
	bool ok = false;
	const QByteArray data = runtimeReadFile(path, &ok);
	return ok ? QString::fromUtf8(data) : QString();
}

bool Runtime::fileExists(const QString &path) const {
	return !path.isEmpty() && QFileInfo::exists(path);
}

bool Runtime::removeFile(const QString &path) {
	if (path.isEmpty()) return false;
	if (!QFileInfo::exists(path)) {
		setError(QString());
		return true;
	}
	if (!QFile::remove(path)) {
		setError(QStringLiteral("cannot remove %1").arg(path));
		return false;
	}
	setError(QString());
	return true;
}

QString Runtime::fileMode(const QString &path) const {
	return runtimeFileMode(path);
}

QString Runtime::keychainRead(const QString &service, const QString &name) const {
	return m_keychain.read(service, name);
}

bool Runtime::keychainWrite(const QString &service, const QString &name, const QString &value) {
	if (!m_keychain.write(service, name, value)) {
		setError(QStringLiteral("cannot store secret %1/%2").arg(service, name));
		return false;
	}
	setError(QString());
	return true;
}

bool Runtime::keychainRemove(const QString &service, const QString &name) {
	if (!m_keychain.remove(service, name)) {
		setError(QStringLiteral("cannot remove secret %1/%2").arg(service, name));
		return false;
	}
	setError(QString());
	return true;
}

bool Runtime::notify(const QString &title, const QString &body) const {
	return notify(title, body, {});
}

bool Runtime::notify(const QString &title, const QString &body, const QVariantMap &options) const {
	return m_notifier.notify(title, body, options);
}

QString Runtime::generateToken() const {
	return generateToken(32);
}

QString Runtime::generateToken(int bytes) const {
	const int count = qBound(16, bytes, 128);
	QByteArray raw(count, Qt::Uninitialized);
	auto *generator = QRandomGenerator::system();
	int offset = 0;
	while (offset < count) {
		const quint32 value = generator->generate();
		const int chunk = qMin(4, count - offset);
		for (int i = 0; i < chunk; ++i) {
			raw[offset + i] = static_cast<char>((value >> (8 * i)) & 0xff);
		}
		offset += chunk;
	}
	return QString::fromLatin1(raw.toBase64(QByteArray::Base64UrlEncoding | QByteArray::OmitTrailingEquals));
}

bool Runtime::spawnService(const QString &name, const QVariantMap &config) {
	const bool ok = m_services.spawnService(name, config);
	setError(ok ? QString() : m_services.lastError());
	return ok;
}

bool Runtime::stopService(const QString &name) {
	const bool ok = m_services.stopService(name);
	setError(ok ? QString() : m_services.lastError());
	return ok;
}

bool Runtime::restartService(const QString &name) {
	const bool ok = m_services.restartService(name);
	setError(ok ? QString() : m_services.lastError());
	return ok;
}

QString Runtime::serviceState(const QString &name) const {
	return m_services.serviceState(name);
}

QVariantList Runtime::services() const {
	return m_services.services();
}

QVariantList Runtime::serviceLogs(const QString &name) const {
	return m_services.serviceLogs(name);
}

void Runtime::stopAllServices() {
	m_services.stopAllServices();
}
