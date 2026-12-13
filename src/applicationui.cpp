#include "applicationui.hpp"
#include <bb/cascades/QmlDocument>
#include <bb/cascades/AbstractPane>
#include <bb/cascades/Application>
#include <QDebug>

using namespace bb::cascades;

ApplicationUI::ApplicationUI(QObject *parent)
    : QObject(parent)
{
    QmlDocument *qml = QmlDocument::create("asset:///qml/main.qml").parent(this);
    qml->setContextProperty("appUI", this);

    AbstractPane *root = qml->createRootObject<AbstractPane>();
    Application::instance()->setScene(root);
}

void ApplicationUI::handleMessage(const QString &json)
{
    // Minimal router. Each feature gets its own branch as we build it out.
    // Real JSON parsing: use QJsonDocument (add QT += core and #include <QJsonDocument>).
    qDebug() << "MyLife received:" << json;

    if (json.contains("\"core.status\"")) {
        reply("core.status", "{\"online\":false,\"note\":\"Sync not configured yet\"}");
    } else if (json.contains("\"vault.list\"")) {
        reply("vault.list", "[]");
    } else if (json.contains("\"mail.list\"")) {
        reply("mail.list", "[]");
    } else if (json.contains("\"chat.list\"")) {
        reply("chat.list", "[]");
    } else {
        reply("error", "{\"message\":\"unknown action\"}");
    }
}

void ApplicationUI::reply(const QString &action, const QString &data)
{
    emit replyReady("{\"action\":\"" + action + "\",\"data\":" + data + "}");
}
