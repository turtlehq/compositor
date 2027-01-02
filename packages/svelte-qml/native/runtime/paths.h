#pragma once
#include <QVariantMap>

// Portable per-OS path resolver for the embedded runtime seam. Every path can
// be overridden with the existing TurtleOS env names (TODAY_*, TRELLIS_HUB_DIR,
// XDG_*, TURTLE_*) so tests and dev shells stay deterministic. `overrides` uses
// the env-var names as keys and takes precedence over the process environment.
QString runtimePlatformName();
QVariantMap resolveRuntimePaths(const QVariantMap &overrides = {});
