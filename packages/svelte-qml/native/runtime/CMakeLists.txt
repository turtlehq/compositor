# Runtime seam for Horizon Stage: portable paths, OS keychain access, native
# notifications, and QProcess service supervision. Built into
# dist/native/SvelteQml/Runtime (on QML_IMPORT_PATH) by `just runtime`.
cmake_minimum_required(VERSION 3.21)
project(sqruntime LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

set(SQRUNTIME_SOURCES
    runtime.h runtime.cpp
    paths.h paths.cpp
    fileio.h fileio.cpp
    keychain.h keychain.cpp
    notifier.h notifier.cpp
    service_supervisor.h service_supervisor.cpp
)
if(APPLE)
    enable_language(OBJCXX)
    set(CMAKE_OBJCXX_STANDARD 20)
    set(CMAKE_OBJCXX_STANDARD_REQUIRED ON)
    list(APPEND SQRUNTIME_SOURCES keychain_mac.mm)
elseif(WIN32)
    list(APPEND SQRUNTIME_SOURCES keychain_win.cpp)
endif()

find_package(Qt6 6.8 REQUIRED COMPONENTS Core Qml Quick Network)
qt_standard_project_setup(REQUIRES 6.8)

qt_add_qml_module(sqruntime
    URI SvelteQml.Runtime
    VERSION 1.0
    PLUGIN_TARGET sqruntime
    OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/../native/SvelteQml/Runtime"
    SOURCES ${SQRUNTIME_SOURCES}
)
target_link_libraries(sqruntime PRIVATE Qt6::Core Qt6::Qml Qt6::Quick Qt6::Network)
if(APPLE)
    set_source_files_properties(keychain_mac.mm PROPERTIES COMPILE_FLAGS -fobjc-arc)
    target_link_libraries(sqruntime PRIVATE "-framework Foundation" "-framework Security")
elseif(WIN32)
    target_link_libraries(sqruntime PRIVATE advapi32)
endif()
