#include "fileio.h"

#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QSaveFile>
#include <QtGlobal>

#ifdef Q_OS_UNIX
#include <cerrno>
#include <sys/stat.h>
#include <unistd.h>
#endif

namespace {

QByteArray nativePath(const QString &path) {
	return QFile::encodeName(path);
}

} // namespace

bool runtimeEnsureDir(const QString &path, int mode, QString *error) {
	if (path.isEmpty()) return false;
	QDir dir;
	if (!dir.mkpath(path)) {
		if (error) *error = QStringLiteral("cannot create directory %1").arg(path);
		return false;
	}
#ifdef Q_OS_UNIX
	// Tighten only the leaf; parents may be shared collections (e.g. ~/Documents).
	::chmod(nativePath(path).constData(), static_cast<mode_t>(mode));
#else
	Q_UNUSED(mode)
#endif
	return true;
}

bool runtimeWriteFile(const QString &path, const QByteArray &data, int mode, QString *error) {
	if (path.isEmpty()) return false;
	const QFileInfo info(path);
	const QString parent = info.absolutePath();
	if (!parent.isEmpty()) {
		if (!runtimeEnsureDir(parent, 0700, error)) return false;
	}
	QSaveFile file(path);
	if (!file.open(QIODevice::WriteOnly)) {
		if (error) *error = file.errorString();
		return false;
	}
	if (file.write(data) != data.size()) {
		if (error) *error = file.errorString();
		file.cancelWriting();
		return false;
	}
	if (!file.commit()) {
		if (error) *error = file.errorString();
		return false;
	}
	QFile::setPermissions(path, QFileDevice::ReadOwner | QFileDevice::WriteOwner);
#ifdef Q_OS_UNIX
	if (::chmod(nativePath(path).constData(), static_cast<mode_t>(mode)) != 0) {
		if (error) *error = QStringLiteral("chmod failed for %1 (errno %2)").arg(path).arg(errno);
		return false;
	}
#else
	Q_UNUSED(mode)
#endif
	return true;
}

QByteArray runtimeReadFile(const QString &path, bool *ok) {
	if (ok) *ok = false;
	if (path.isEmpty()) return {};
	QFile file(path);
	if (!file.open(QIODevice::ReadOnly)) return {};
	const QByteArray data = file.readAll();
	if (ok) *ok = true;
	return data;
}

QString runtimeFileMode(const QString &path) {
#ifdef Q_OS_UNIX
	struct stat st {};
	if (::stat(nativePath(path).constData(), &st) != 0) return {};
	return QString::number(static_cast<int>(st.st_mode & 0777), 8);
#else
	Q_UNUSED(path)
	return {};
#endif
}
