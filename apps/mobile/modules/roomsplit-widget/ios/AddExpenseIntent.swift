import AppIntents
import Foundation

/// "Hey Siri, add an expense in RoomSplit AI". Siri asks "What was it?", the sentence goes to the
/// quick-expense function with the access token the app last stored, and Siri reads back the result.
/// The app does not open. A missing or expired session, or a question from the server, is answered
/// in words and the user finishes in the app.
@available(iOS 16.0, *)
struct AddExpenseIntent: AppIntent {
  static var title: LocalizedStringResource = "Add expense"
  static var description = IntentDescription("Say an expense, like 350 rupees groceries, and RoomSplit AI saves it.")
  static var openAppWhenRun = false

  @Parameter(title: "What was it?", requestValueDialog: "What was it? For example, 350 rupees groceries.")
  var sentence: String

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let d = QuickStore.defaults
    guard
      let base = d.string(forKey: "supabase_url"), !base.isEmpty,
      let key = d.string(forKey: "supabase_key"),
      let token = d.string(forKey: "access_token"),
      let room = d.string(forKey: "room_id"),
      d.double(forKey: "expires_at") > Date().timeIntervalSince1970 + 30
    else { return .result(dialog: "Open RoomSplit AI once to sign in again, then try again.") }

    let day = DateFormatter()
    day.dateFormat = "yyyy-MM-dd"
    day.locale = Locale(identifier: "en_US_POSIX")
    let body: [String: Any] = [
      "idempotency_key": UUID().uuidString,
      "source": "widget_voice",
      "room_id": room,
      "client_date": day.string(from: Date()),
      "transcript": sentence,
      "receipt": NSNull(),
      "force_duplicate": false,
      "answer": NSNull(),
    ]
    var req = URLRequest(url: URL(string: base + "/functions/v1/quick-expense")!, timeoutInterval: 20)
    req.httpMethod = "POST"
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
    req.setValue(key, forHTTPHeaderField: "apikey")
    req.httpBody = try JSONSerialization.data(withJSONObject: body)

    do {
      let (data, resp) = try await URLSession.shared.data(for: req)
      guard (resp as? HTTPURLResponse)?.statusCode == 200,
            let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
            json["status"] as? String == "saved",
            let s = json["summary"] as? [String: Any],
            let paise = s["amount_paise"] as? Int
      else { return .result(dialog: "That needs a detail. Open RoomSplit AI and add it there.") }
      let amount = paise % 100 == 0 ? "\(paise / 100) rupees" : String(format: "%.2f rupees", Double(paise) / 100)
      return .result(dialog: "Saved \(amount) for \(s["name"] as? String ?? "your expense"). You can undo it in the app.")
    } catch {
      return .result(dialog: "Could not reach RoomSplit AI. Check your connection and try again.")
    }
  }
}

@available(iOS 16.4, *)
struct RoomSplitShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: AddExpenseIntent(),
      phrases: ["Add an expense in \(.applicationName)", "Add a \(.applicationName) expense"],
      shortTitle: "Add expense",
      systemImageName: "plus.circle"
    )
  }
}
