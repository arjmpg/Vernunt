import SwiftUI
import WebKit
import UserNotifications

@main
struct VernuntApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    @State private var incomingUrl: URL? = nil
    
    var body: some Scene {
        WindowGroup {
            ContentView(incomingUrl: $incomingUrl)
                .preferredColorScheme(.light)
                .onOpenURL { url in
                    guard let scheme = url.scheme?.lowercased(), scheme == "https",
                          let host = url.host?.lowercased(),
                          ["app.vernunt.com", "www.app.vernunt.com", "vernunt.com", "www.vernunt.com"].contains(host) else {
                        return
                    }
                    incomingUrl = url
                }
        }
    }
}

class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey : Any]? = nil
    ) -> Bool {
        // Configure Push Notifications
        UNUserNotificationCenter.current().delegate = self
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound]) { granted, error in
            if granted {
                DispatchQueue.main.async {
                    application.registerForRemoteNotifications()
                }
            }
        }
        return true
    }
    
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let tokenParts = deviceToken.map { data in String(format: "%02.2hhx", data) }
        let token = tokenParts.joined()
        print("Vernunt APNs Device Token: \(token)")
    }
    
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .badge, .sound])
    }
}
