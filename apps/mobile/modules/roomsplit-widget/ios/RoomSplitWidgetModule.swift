import ExpoModulesCore

/// Same JS surface as the Android module (src/lib/widget.ts). iOS has no home-screen widget here, so
/// update and clear only keep the stored values the Siri intent needs.
public class RoomSplitWidgetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RoomSplitWidget")

    Function("update") { (_ latest: String?, _ status: String) in }

    Function("setSession") { (url: String, key: String, token: String, expiresAt: Double) in
      let d = QuickStore.defaults
      d.set(url, forKey: "supabase_url")
      d.set(key, forKey: "supabase_key")
      d.set(token, forKey: "access_token")
      d.set(expiresAt, forKey: "expires_at")
    }

    Function("setRoom") { (roomId: String?) in
      if let roomId, !roomId.isEmpty { QuickStore.defaults.set(roomId, forKey: "room_id") } else { QuickStore.defaults.removeObject(forKey: "room_id") }
    }

    // Sign-out: the intent must not outlive the session.
    Function("clear") {
      for k in ["supabase_url", "supabase_key", "access_token", "expires_at", "room_id"] { QuickStore.defaults.removeObject(forKey: k) }
    }
  }
}

enum QuickStore {
  static let defaults = UserDefaults.standard
}
