import MarsBankCore
import SwiftUI

@main
struct MarsBankApp: App {
    var body: some Scene {
        WindowGroup {
            MarsBankBootstrapView()
        }
    }
}

struct MarsBankBootstrapView: View {
    private let snapshot = SeedResidents.snapshot(for: SeedResidents.cameron)

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                Text("MARS BANK")
                    .font(.headline)
                    .tracking(2)
                Text("Client \(snapshot.customer.memberId) · \(snapshot.customer.displayName)")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Text(LedgerEngine.depositAvailableTotal(accounts: snapshot.accounts).formattedTokens)
                    .font(.title2.monospacedDigit().weight(.semibold))
                    .foregroundStyle(Color(red: 0.141, green: 0.329, blue: 0.839))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(24)
            .navigationTitle("Token register")
        }
    }
}
