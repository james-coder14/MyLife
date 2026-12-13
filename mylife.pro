APP_NAME = MyLife

CONFIG += qt warn_on cascades10
QT += core declarative network

LIBS += -lbb -lbbcascadesmultimedia -lbbsystem

SOURCES += src/main.cpp src/applicationui.cpp
HEADERS += src/applicationui.hpp

OTHER_FILES += bar-descriptor.xml assets/* qml/*.qml
