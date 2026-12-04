// Texts of Settings > Claude (MCP). Product names (Claude, Claude Code, Claude Desktop) stay as they are.
import { defineMessages } from '../../i18n';

export const mcpMessages = defineMessages({
  tr: {
    title: 'Claude (MCP)',
    intro:
      'Yerleşik MCP sunucusu, Claude gibi bir yapay zekâ asistanının projelerini, notlarını, yol haritanı, planını ve Studio içeriğini doğrudan okuyup güncellemesini sağlar. Asistanın yaptığı değişiklikler de Yayınla ekranında incelemeni bekler; asistan hiçbir şeyi yayınlamaz. Sunucu yalnızca bu bilgisayardan gelen bağlantıları kabul eder.',
    githubNote: 'MCP sunucusu yerel sunucuyla (npm start) ya da masaüstü uygulamasıyla çalışır; GitHub modunda kullanılamaz.',
    loading: 'Yükleniyor…',
    loadFailed: (error: string) => `MCP ayarları okunamadı: ${error}`,
    retry: 'Tekrar dene',

    modeLabel: 'MCP sunucusu',
    modes: { on: 'Açık', 'read-only': 'Salt okunur', off: 'Kapalı' },
    modeHint: 'Salt okunur modda asistan içeriği okuyabilir ama hiçbir şeyi değiştiremez.',
    modeSaved: (mode: string) => `MCP sunucusu: ${mode}.`,
    modeFailed: (error: string) => `Ayar değiştirilemedi: ${error}`,
    modeLocked:
      'HQ_MCP ortam değişkeni tanımlı ve bu ayardan önce gelir. Buradan değiştirmek için değişkeni kaldırıp sunucuyu yeniden başlat.',
    settingsFile: (file: string) => `Ayarın saklandığı yer: ${file}`,

    offNote: 'MCP sunucusu kapalı. Bağlantı bilgilerini görmek ve asistanı bağlamak için yukarıdan aç.',
    readOnlyNote: 'Salt okunur mod açık: bağlanan asistan yalnızca okuyabilir.',
    demoNote:
      'Şu an demo içeriğe bakıyorsun. Demo geçici bir kopyadır ve uygulama kapanınca silinir; asistanı bağlamak ancak kendi içerik klasörünle anlamlıdır. Demo içerikte bağlantı yalnızca uygulama açıkken çalışır.',

    recommended: 'Önerilen',
    codeTitle: 'Claude Code',
    codeIntro: 'Terminalde bu komutu bir kez çalıştır. Sunucu tüm projelerinde kullanılabilir olur.',
    codeWindows: 'Komutu Komut İstemi’nde (cmd) çalıştır.',
    codeWhat: 'Claude Code komutu',

    desktopTitle: 'Claude Desktop',
    desktopIntro:
      'Bu bloğu claude_desktop_config.json dosyasına ekle (içinde başka sunucular varsa project-hq girdisini mevcut mcpServers içine koy), sonra Claude Desktop’ı yeniden başlat.',
    desktopWhere: 'Dosyayı açmak için: Claude Desktop > Ayarlar > Geliştirici > Yapılandırmayı düzenle (Settings > Developer > Edit Config).',
    desktopWhat: 'Claude Desktop yapılandırması',

    httpTitle: 'HTTP',
    httpIntro: 'HTTP ile bağlanabilen istemciler için. Uygulama açık olduğu sürece çalışır.',
    httpDesktopNote: 'Masaüstü uygulamasında bu adresin portu açılıştan açılışa değişebilir; kalıcı bağlantı için yukarıdaki stdio seçeneklerini kullan.',
    httpUrl: 'Adres',
    httpUrlWhat: 'MCP adresi',
    httpHeader: 'Başlık',
    httpHeaderWhat: 'Authorization başlığı (token dahil)',
    httpCommand: 'Claude Code komutu',
    httpCommandWhat: 'HTTP için Claude Code komutu (token dahil)',
    tokenHidden: (tail: string) => `Token gizli, son dört karakteri ${tail.split('').join(' ')}`,
    regenerate: 'Token’ı yenile',
    regenerateTitle: 'Token yenilensin mi?',
    regenerateText:
      'Yeni bir token oluşturulur ve eskisi hemen geçersiz olur. HTTP ile bağlanan istemcilerin ayarını yeni token’la güncellemen gerekir. stdio bağlantıları etkilenmez.',
    regenerateConfirm: 'Yenile',
    regenerated: 'Yeni token oluşturuldu. HTTP istemcilerini güncelle.',
    regenerateFailed: (error: string) => `Token yenilenemedi: ${error}`,

    canTitle: 'Asistan neler yapabilir?',
    can: [
      'Projeleri, notları, yol haritasını, planı ve Studio içeriğini okuyup düzenleyebilir.',
      'Yayınlayamaz, değişiklikleri geri alamaz ve uzak depodan çekemez; bunları sen yaparsın.',
      'Studio’daki onay adımlarını onaylayamaz; onay her zaman senden gelir.',
      'Token ya da şifre gibi gizli bilgileri içeriğe yazmayı reddeder.',
    ],

    errors: {
      env_override: 'Bu değer ortam değişkeninden geliyor, buradan değiştirilemez.',
      invalid_mcp_mode: 'Geçersiz mod.',
    } as Record<string, string>,
  },
  en: {
    title: 'Claude (MCP)',
    intro:
      'The built-in MCP server lets an AI assistant such as Claude read and update your projects, notes, roadmap, plan and Studio directly. Changes the assistant makes still wait for your review in Publish; the assistant never publishes anything. The server only accepts connections from this computer.',
    githubNote: 'The MCP server needs the local server (npm start) or the desktop app; it is not available in GitHub mode.',
    loading: 'Loading…',
    loadFailed: (error: string) => `Could not read the MCP settings: ${error}`,
    retry: 'Try again',

    modeLabel: 'MCP server',
    modes: { on: 'On', 'read-only': 'Read-only', off: 'Off' },
    modeHint: 'In read-only mode the assistant can read your content but cannot change anything.',
    modeSaved: (mode: string) => `MCP server: ${mode}.`,
    modeFailed: (error: string) => `Could not change the setting: ${error}`,
    modeLocked:
      'The HQ_MCP environment variable is set and wins over this setting. Unset it and restart the server to change it here.',
    settingsFile: (file: string) => `Saved in ${file}`,

    offNote: 'The MCP server is off. Turn it on above to see the connection details and connect an assistant.',
    readOnlyNote: 'Read-only mode is on: a connected assistant can only read.',
    demoNote:
      'You are looking at the demo content. It is a temporary copy that is deleted when the app closes, so connecting an assistant is only useful with your own content folder. With the demo content, connections work only while the app is open.',

    recommended: 'Recommended',
    codeTitle: 'Claude Code',
    codeIntro: 'Run this command once in a terminal. The server is then available in all your projects.',
    codeWindows: 'Run the command in Command Prompt (cmd).',
    codeWhat: 'Claude Code command',

    desktopTitle: 'Claude Desktop',
    desktopIntro:
      'Add this block to claude_desktop_config.json (if it already lists other servers, put the project-hq entry inside the existing mcpServers), then restart Claude Desktop.',
    desktopWhere: 'To open the file: Claude Desktop > Settings > Developer > Edit Config.',
    desktopWhat: 'Claude Desktop configuration',

    httpTitle: 'HTTP',
    httpIntro: 'For clients that can connect over HTTP. Works while the app is running.',
    httpDesktopNote: 'In the desktop app the port of this address can change between launches; use the stdio options above for a lasting connection.',
    httpUrl: 'URL',
    httpUrlWhat: 'MCP URL',
    httpHeader: 'Header',
    httpHeaderWhat: 'Authorization header (includes the token)',
    httpCommand: 'Claude Code command',
    httpCommandWhat: 'Claude Code command for HTTP (includes the token)',
    tokenHidden: (tail: string) => `Token hidden, last four characters ${tail.split('').join(' ')}`,
    regenerate: 'Regenerate token',
    regenerateTitle: 'Regenerate the token?',
    regenerateText:
      'A new token is created and the old one stops working at once. Clients that connect over HTTP must be updated with the new token. stdio connections are not affected.',
    regenerateConfirm: 'Regenerate',
    regenerated: 'New token created. Update your HTTP clients.',
    regenerateFailed: (error: string) => `Could not regenerate the token: ${error}`,

    canTitle: 'What the assistant can do',
    can: [
      'Read and edit projects, notes, the roadmap, the plan and Studio.',
      'It cannot publish, discard changes or pull from the remote; you do that.',
      'It cannot approve Studio gates; approval always comes from you.',
      'It refuses to write secrets such as tokens or passwords into your content.',
    ],

    errors: {
      env_override: 'This value comes from an environment variable and cannot be changed here.',
      invalid_mcp_mode: 'Invalid mode.',
    } as Record<string, string>,
  },
});

export type McpMessages = (typeof mcpMessages)['tr'];
