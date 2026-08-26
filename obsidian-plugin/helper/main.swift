import Foundation

struct HelperSettings: Decodable {
    var centeredFontSize: Double?
    var centeredIsTitleBold: Bool?
    var centeredIsCharacterBold: Bool?
    var centeredIsSceneHeadingBold: Bool?
    var centeredIsTransitionBold: Bool?
    var centeredShowRightSceneNumber: Bool?
    var koreanFontSize: Double?
    var koreanIsTitleBold: Bool?
    var koreanIsSceneBold: Bool?
    var koreanIsCharacterBold: Bool?
    var koreanIsTransitionBold: Bool?
    var koreanCharacterAlignment: String?
}

struct Arguments {
    var inputPath: String?
    var outputPath: String?
    var format: String?
    var settingsPath: String?
}

let args = parseArguments(CommandLine.arguments.dropFirst())

guard let inputPath = args.inputPath,
      let outputPath = args.outputPath,
      let format = args.format else {
    fputs("Usage: scconvert-helper --input <path> --output <path> --format <korean|centered> [--settings <path>]\n", stderr)
    exit(2)
}

do {
    let source = try String(contentsOfFile: inputPath, encoding: .utf8)
    let settings = try args.settingsPath.map(loadSettings)
    let config = LayoutConfig()

    switch format {
    case "korean":
        config.formatType = .korean
    case "centered":
        config.formatType = .centered
    default:
        fputs("Unsupported format: \(format)\n", stderr)
        exit(2)
    }

    apply(settings, to: config)

    let parser = MarkdownParser(formatType: config.formatType)
    let elements = parser.parse(stripFrontmatter(from: source))
    let generator = PDFGenerator(config: config)
    let pdfData = generator.generatePDF(from: elements)
    try pdfData.write(to: URL(fileURLWithPath: outputPath))
} catch {
    fputs("scconvert-helper failed: \(error)\n", stderr)
    exit(1)
}

func parseArguments(_ values: ArraySlice<String>) -> Arguments {
    var result = Arguments()
    var iterator = values.makeIterator()

    while let key = iterator.next() {
        guard let value = iterator.next() else { break }

        switch key {
        case "--input":
            result.inputPath = value
        case "--output":
            result.outputPath = value
        case "--format":
            result.format = value
        case "--settings":
            result.settingsPath = value
        default:
            continue
        }
    }

    return result
}

func loadSettings(from path: String) throws -> HelperSettings {
    let data = try Data(contentsOf: URL(fileURLWithPath: path))
    return try JSONDecoder().decode(HelperSettings.self, from: data)
}

func apply(_ settings: HelperSettings?, to config: LayoutConfig) {
    guard let settings else { return }

    if let value = settings.centeredFontSize {
        config.centeredFontSize = CGFloat(value)
    }
    if let value = settings.centeredIsTitleBold {
        config.centeredIsTitleBold = value
    }
    if let value = settings.centeredIsCharacterBold {
        config.centeredIsCharacterBold = value
    }
    if let value = settings.centeredIsSceneHeadingBold {
        config.centeredIsSceneHeadingBold = value
    }
    if let value = settings.centeredIsTransitionBold {
        config.centeredIsTransitionBold = value
    }
    if let value = settings.centeredShowRightSceneNumber {
        config.centeredShowRightSceneNumber = value
    }
    if let value = settings.koreanFontSize {
        config.koreanFontSize = CGFloat(value)
    }
    if let value = settings.koreanIsTitleBold {
        config.koreanIsTitleBold = value
    }
    if let value = settings.koreanIsSceneBold {
        config.koreanIsSceneBold = value
    }
    if let value = settings.koreanIsCharacterBold {
        config.koreanIsCharacterBold = value
    }
    if let value = settings.koreanIsTransitionBold {
        config.koreanIsTransitionBold = value
    }
    if let value = settings.koreanCharacterAlignment {
        config.koreanCharacterAlignment = value == "left" ? .left : .right
    }
}

func stripFrontmatter(from text: String) -> String {
    let normalized = text.replacingOccurrences(of: "\u{FEFF}", with: "")
    let lines = normalized.components(separatedBy: .newlines)

    guard lines.first?.trimmingCharacters(in: .whitespaces) == "---" else {
        return text
    }

    guard let closingIndex = lines.dropFirst().firstIndex(where: {
        $0.trimmingCharacters(in: .whitespaces) == "---"
    }) else {
        return text
    }

    return lines.dropFirst(closingIndex + 1).joined(separator: "\n")
}
