import { Modal, Notice, Plugin, PluginSettingTab, Setting, type App } from "obsidian";
import { writeFile } from "node:fs/promises";
import { parseScenario } from "./parser";
import { renderFullDocumentHtml, renderScenarioHtml } from "./renderer";
import {
  DEFAULT_SETTINGS,
  type KoreanCharacterAlignment,
  type ScenarioConverterSettings,
  type ScenarioFormat
} from "./settings";

export default class ScenarioConverterPlugin extends Plugin {
  settings: ScenarioConverterSettings = DEFAULT_SETTINGS;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new ScenarioConverterSettingTab(this.app, this));

    this.addCommand({
      id: "convert-korean-scenario",
      name: "컨버팅 - 구형식",
      callback: () => this.previewActiveNote("korean")
    });

    this.addCommand({
      id: "convert-centered-scenario",
      name: "컨버팅 - 중앙 정렬식",
      callback: () => this.previewActiveNote("centered")
    });
  }

  async loadSettings(): Promise<void> {
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(await this.loadData())
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private async previewActiveNote(format: ScenarioFormat): Promise<void> {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new Notice("활성 노트가 없습니다.");
      return;
    }

    const source = await this.app.vault.read(file);
    const elements = parseScenario(source);
    new ScenarioPreviewModal(
      this.app,
      file.basename,
      format,
      this.settings,
      renderScenarioHtml(elements, { format, settings: this.settings }),
      renderFullDocumentHtml(elements, { format, settings: this.settings })
    ).open();
  }
}

class ScenarioPreviewModal extends Modal {
  constructor(
    app: App,
    private readonly sourceName: string,
    private readonly format: ScenarioFormat,
    private readonly settings: ScenarioConverterSettings,
    private readonly previewHtml: string,
    private readonly documentHtml: string
  ) {
    super(app);
  }

  onOpen(): void {
    this.titleEl.setText(this.format === "korean" ? "구형식 시나리오" : "중앙 정렬식 시나리오");
    this.contentEl.empty();
    this.contentEl.addClass("scenario-converter-modal");

    const toolbar = this.contentEl.createDiv({ cls: "scenario-converter-toolbar" });
    const pdfButton = toolbar.createEl("button", { text: "PDF 저장" });
    pdfButton.addEventListener("click", () => {
      void this.exportPdf();
    });

    this.contentEl.createDiv().innerHTML = this.previewHtml;
  }

  private async exportPdf(): Promise<void> {
    try {
      const savePath = await choosePdfPath(this.sourceName, this.format);
      if (!savePath) {
        return;
      }

      const pdf = await renderPdfBuffer(this.documentHtml, this.settings);
      await writeFile(savePath, pdf);
      new Notice(`PDF 저장 완료: ${savePath}`);
    } catch (error) {
      console.error(error);
      new Notice("PDF 저장에 실패했습니다. 개발자 콘솔을 확인하세요.");
    }
  }
}

class ScenarioConverterSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ScenarioConverterPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Scenario Converter" });

    new Setting(containerEl)
      .setName("중앙 정렬식 폰트 크기")
      .addSlider((slider) => slider
        .setLimits(8, 24, 0.5)
        .setValue(this.plugin.settings.centeredFontSize)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.plugin.settings.centeredFontSize = value;
          await this.plugin.saveSettings();
        }));

    addToggle(containerEl, "중앙 정렬식 씬 헤딩 볼드", this.plugin.settings.centeredIsSceneHeadingBold, async (value) => {
      this.plugin.settings.centeredIsSceneHeadingBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "중앙 정렬식 캐릭터 볼드", this.plugin.settings.centeredIsCharacterBold, async (value) => {
      this.plugin.settings.centeredIsCharacterBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "중앙 정렬식 오른쪽 씬 번호 표시", this.plugin.settings.centeredShowRightSceneNumber, async (value) => {
      this.plugin.settings.centeredShowRightSceneNumber = value;
      await this.plugin.saveSettings();
    });

    new Setting(containerEl)
      .setName("구형식 폰트 크기")
      .addSlider((slider) => slider
        .setLimits(8, 24, 0.5)
        .setValue(this.plugin.settings.koreanFontSize)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.plugin.settings.koreanFontSize = value;
          await this.plugin.saveSettings();
        }));

    addToggle(containerEl, "구형식 씬 헤딩 볼드", this.plugin.settings.koreanIsSceneBold, async (value) => {
      this.plugin.settings.koreanIsSceneBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "구형식 캐릭터 볼드", this.plugin.settings.koreanIsCharacterBold, async (value) => {
      this.plugin.settings.koreanIsCharacterBold = value;
      await this.plugin.saveSettings();
    });

    new Setting(containerEl)
      .setName("구형식 캐릭터 이름 정렬")
      .addDropdown((dropdown) => dropdown
        .addOption("right", "오른쪽")
        .addOption("left", "왼쪽")
        .setValue(this.plugin.settings.koreanCharacterAlignment)
        .onChange(async (value) => {
          this.plugin.settings.koreanCharacterAlignment = value as KoreanCharacterAlignment;
          await this.plugin.saveSettings();
        }));
  }
}

function addToggle(
  containerEl: HTMLElement,
  name: string,
  value: boolean,
  onChange: (value: boolean) => Promise<void>
): void {
  new Setting(containerEl)
    .setName(name)
    .addToggle((toggle) => toggle
      .setValue(value)
      .onChange(onChange));
}

async function choosePdfPath(sourceName: string, format: ScenarioFormat): Promise<string | null> {
  const electron = window.require?.("electron") as ElectronApi | undefined;
  const dialog = electron?.remote?.dialog ?? electron?.dialog;
  if (!dialog?.showSaveDialog) {
    new Notice("PDF 저장은 Obsidian 데스크톱 앱에서만 지원됩니다.");
    return null;
  }

  const suffix = format === "korean" ? "구형식" : "중앙정렬식";
  const result = await dialog.showSaveDialog({
    title: "PDF 저장",
    defaultPath: `${sourceName}-${suffix}.pdf`,
    filters: [{ name: "PDF", extensions: ["pdf"] }]
  });

  return result.canceled || !result.filePath ? null : result.filePath;
}

async function renderPdfBuffer(html: string, settings: ScenarioConverterSettings): Promise<Buffer> {
  const electron = window.require?.("electron") as ElectronApi | undefined;
  const BrowserWindow = electron?.remote?.BrowserWindow ?? electron?.BrowserWindow;

  if (!BrowserWindow) {
    throw new Error("Electron BrowserWindow is unavailable.");
  }

  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      offscreen: true
    }
  });

  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    return await win.webContents.printToPDF({
      printBackground: true,
      pageSize: "A4",
      margins: {
        marginType: "none"
      },
      preferCSSPageSize: true
    });
  } finally {
    win.destroy();
  }
}

interface ElectronApi {
  dialog?: ElectronDialog;
  BrowserWindow?: BrowserWindowConstructor;
  remote?: {
    dialog?: ElectronDialog;
    BrowserWindow?: BrowserWindowConstructor;
  };
}

interface ElectronDialog {
  showSaveDialog(options: {
    title: string;
    defaultPath: string;
    filters: Array<{ name: string; extensions: string[] }>;
  }): Promise<{ canceled: boolean; filePath?: string }>;
}

interface BrowserWindowConstructor {
  new(options: {
    show: boolean;
    webPreferences: {
      offscreen: boolean;
    };
  }): BrowserWindowLike;
}

interface BrowserWindowLike {
  loadURL(url: string): Promise<void>;
  destroy(): void;
  webContents: {
    printToPDF(options: {
      printBackground: boolean;
      pageSize: string;
      margins: {
        marginType: "none";
      };
      preferCSSPageSize: boolean;
    }): Promise<Buffer>;
  };
}
