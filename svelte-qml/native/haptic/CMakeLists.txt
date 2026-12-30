# Trackpad ticks through `turtle-haptic`, as the QML module SvelteQml.Haptic.
# `just haptic` builds it into dist/native/SvelteQml/Haptic (on QML_IMPORT_PATH).
cmake_minimum_required(VERSION 3.21)
project(sqhaptic LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

find_package(Qt6 6.8 REQUIRED COMPONENTS Core Qml)
qt_standard_project_setup(REQUIRES 6.8)

qt_add_qml_module(sqhaptic
    URI SvelteQml.Haptic
    VERSION 1.0
    PLUGIN_TARGET sqhaptic
    OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/../native/SvelteQml/Haptic"
    SOURCES haptic.h haptic.cpp
)
target_link_libraries(sqhaptic PRIVATE Qt6::Core Qt6::Qml)
