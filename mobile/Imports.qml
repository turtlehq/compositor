// Never loaded. svelte-qml creates its items from strings, which Qt's packager
// can't see, so this names every QML module the app has to ship.
import QtCore
import QtQml.WorkerScript
import QtQuick
import QtQuick.Effects
import QtQuick.Shapes
import QtQuick.Window

Item {}
