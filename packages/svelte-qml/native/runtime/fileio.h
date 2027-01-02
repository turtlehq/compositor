#pragma once
#include <QByteArray>
#include <QString>

// Owner-only atomic file helpers shared by the runtime plugin (config files
// and the 0600 keychain file fallback).
bool runtimeEnsureDir(const QString &path, int mode = 0700, QString *error = nullptr);
bool runtimeWriteFile(const QString &path, const QByteArray &data, int mode = 0600, QString *error = nullptr);
QByteArray runtimeReadFile(const QString &path, bool *ok = nullptr);
QString runtimeFileMode(const QString &path);
