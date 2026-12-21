import Foundation

public enum PayIdLookup: Equatable, Sendable {
    case ok(ResolvedPayId)
    case own
    case invalid
}

public enum ResidentPayIdLookup: Equatable, Sendable {
    case ok(resident: DemoResident, payee: ResolvedPayId)
    case own
    case unknownResident
    case invalid
}

public struct ResidentHandleSuggestion: Equatable, Hashable, Sendable, Identifiable {
    public var id: String { slug }
    public let slug: String
    public let handle: String
    public let email: String
    public let displayName: String
}

/// PayID & Cursor directory resolution mirroring `lib/payid.ts`.
public enum PayIdDirectory {
    private struct DirectoryEntry: Sendable {
        let aliases: [String]
        let payee: ResolvedPayId
    }

    private static let directory: [DirectoryEntry] = [
        DirectoryEntry(
            aliases: ["@cursor", "cursor", "team@cursor.com", "cursor@cursor.com"],
            payee: ResolvedPayId(
                scheme: .cursor,
                id: "@cursor",
                displayName: "Cursor",
                institution: "Cursor"
            )
        ),
        DirectoryEntry(
            aliases: ["@spacexai", "spacexai", "spacexai@cursor.com"],
            payee: ResolvedPayId(
                scheme: .cursor,
                id: "@spacexai",
                displayName: "SpaceXAI",
                institution: "Cursor"
            )
        ),
    ]

    public static func normalize(_ raw: String) -> String {
        raw.trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
            .components(separatedBy: .whitespacesAndNewlines)
            .joined()
    }

    public static func suggestedPayIds(ownerEmail: String = SeedResidents.cameron.email) -> [ResolvedPayId] {
        let normalizedOwner = normalize(ownerEmail)
        let residents = SeedResidents.all
            .filter { normalize($0.email) != normalizedOwner }
            .map { residentPayee($0) }
        return directory.map(\.payee) + residents
    }

    public static func suggestedResidentHandles(
        ownerEmail: String = SeedResidents.cameron.email
    ) -> [ResidentHandleSuggestion] {
        let normalizedOwner = normalize(ownerEmail)
        return SeedResidents.all
            .filter { normalize($0.email) != normalizedOwner }
            .map { resident in
                ResidentHandleSuggestion(
                    slug: resident.slug,
                    handle: "@\(resident.slug)",
                    email: resident.email,
                    displayName: resident.givenName
                )
            }
    }

    public static func lookupResident(
        _ raw: String,
        ownerEmail: String = SeedResidents.cameron.email
    ) -> ResidentPayIdLookup {
        let id = normalize(raw)
        guard !id.isEmpty else { return .invalid }
        if ownAliases(for: ownerEmail).contains(id) { return .own }

        if let resident = matchResident(id) {
            return .ok(resident: resident, payee: residentPayee(resident))
        }

        if isValidEmail(id) || isValidHandle(id) {
            return .unknownResident
        }
        return .invalid
    }

    public static func lookup(
        _ raw: String,
        ownerEmail: String = SeedResidents.cameron.email
    ) -> PayIdLookup {
        let id = normalize(raw)
        guard !id.isEmpty else { return .invalid }
        if ownAliases(for: ownerEmail).contains(id) { return .own }

        if let listed = directory.first(where: { $0.aliases.contains(id) }) {
            return .ok(listed.payee)
        }

        if let resident = matchResident(id) {
            return .ok(residentPayee(resident))
        }

        if isValidEmail(id), let atIndex = id.lastIndex(of: "@") {
            let localPart = String(id[..<atIndex])
            let domain = String(id[id.index(after: atIndex)...])
            let cursorHosted = domain == "cursor.com"
            return .ok(ResolvedPayId(
                scheme: cursorHosted ? .cursor : .payid,
                id: id,
                displayName: titleFromHandle(localPart),
                institution: cursorHosted ? "Cursor" : "PayID"
            ))
        }

        if isValidHandle(id) {
            let handle = id.hasPrefix("@") ? id : "@\(id)"
            return .ok(ResolvedPayId(
                scheme: .cursor,
                id: handle,
                displayName: titleFromHandle(handle),
                institution: "Cursor"
            ))
        }

        return .invalid
    }

    public static func label(for payee: ResolvedPayId) -> String {
        payee.scheme == .cursor ? "Cursor account" : "PayID"
    }

    // MARK: - Helpers

    private static func ownAliases(for ownerEmail: String) -> Set<String> {
        let normalizedOwner = normalize(ownerEmail)
        guard let owner = SeedResidents.all.first(where: { normalize($0.email) == normalizedOwner }) else {
            return [normalizedOwner]
        }
        return [
            normalize(owner.email),
            "@\(owner.slug)",
            owner.slug,
            "customer-\(owner.slug)",
        ]
    }

    private static func matchResident(_ normalizedId: String) -> DemoResident? {
        SeedResidents.all.first { entry in
            let email = normalize(entry.email)
            return normalizedId == email || normalizedId == entry.slug || normalizedId == "@\(entry.slug)"
        }
    }

    private static func residentPayee(_ resident: DemoResident) -> ResolvedPayId {
        ResolvedPayId(
            scheme: .payid,
            id: resident.email,
            displayName: resident.givenName,
            institution: "Mars Bank"
        )
    }

    private static func isValidEmail(_ value: String) -> Bool {
        let parts = value.split(separator: "@", omittingEmptySubsequences: false)
        guard parts.count == 2,
              !parts[0].isEmpty,
              parts[1].contains("."),
              !parts[1].hasPrefix("."),
              !parts[1].hasSuffix(".")
        else { return false }
        return !value.contains(where: \.isWhitespace)
    }

    private static func isValidHandle(_ value: String) -> Bool {
        let body = value.hasPrefix("@") ? String(value.dropFirst()) : value
        guard (2...32).contains(body.count) else { return false }
        return body.allSatisfy { char in
            char.isASCII && (char.isLowercase || char.isNumber || char == "." || char == "_" || char == "-")
        }
    }

    private static func titleFromHandle(_ value: String) -> String {
        let stripped = value.hasPrefix("@") ? String(value.dropFirst()) : value
        let separators = CharacterSet(charactersIn: "._-")
        let words = stripped
            .components(separatedBy: separators)
            .filter { !$0.isEmpty }
            .map { word in
                word.prefix(1).uppercased() + word.dropFirst()
            }
        return words.isEmpty ? value : words.joined(separator: " ")
    }
}
