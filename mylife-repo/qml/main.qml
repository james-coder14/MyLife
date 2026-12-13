import bb.cascades 1.2

Page {
    Container {
        layout: DockLayout {}
        WebView {
            id: web
            url: "local:///assets/index.html"

            // JS -> C++
            onMessageReceived: {
                appUI.handleMessage(message.data)
            }
        }
    }

    attachedObjects: [
        Connections {
            target: appUI
            onReplyReady: {
                web.postMessage(json)
            }
        }
    ]
}
