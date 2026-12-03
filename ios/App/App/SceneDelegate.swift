import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = CAPBridgeViewController()
        window?.makeKeyAndVisible()
        // The web view is created once the window shows its root; hide the grey bars so it reads as an app.
        if let scrollView = (window?.rootViewController as? CAPBridgeViewController)?.webView?.scrollView {
            scrollView.showsVerticalScrollIndicator = false
            scrollView.showsHorizontalScrollIndicator = false
        }
        // Behind the page before it paints: the app's canvas, dark when the phone is, so nothing flashes.
        let canvas = UIColor { $0.userInterfaceStyle == .dark
            ? UIColor(red: 0x16 / 255, green: 0x15 / 255, blue: 0x14 / 255, alpha: 1)
            : UIColor(red: 0xF2 / 255, green: 0xEF / 255, blue: 0xEA / 255, alpha: 1) }
        if let webView = (window?.rootViewController as? CAPBridgeViewController)?.webView {
            webView.isOpaque = false
            webView.backgroundColor = canvas
            webView.scrollView.backgroundColor = canvas
        }
        window?.backgroundColor = canvas

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
