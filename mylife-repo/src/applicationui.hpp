#ifndef APPLICATIONUI_HPP
#define APPLICATIONUI_HPP

#include <QObject>
#include <QString>

namespace bb { namespace cascades { class Application; class QmlDocument; class AbstractPane; } }

class ApplicationUI : public QObject
{
    Q_OBJECT
public:
    explicit ApplicationUI(QObject *parent = 0);
    virtual ~ApplicationUI() {}

    // Called from QML when the web layer sends a message.
    // Message format: {"action":"<name>","payload":{...}}
    Q_INVOKABLE void handleMessage(const QString &json);

signals:
    // QML listens for this and forwards the reply into the WebView.
    void replyReady(const QString &json);

private:
    void reply(const QString &action, const QString &data);
};

#endif
