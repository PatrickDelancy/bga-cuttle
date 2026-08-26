declare function _(text: string): string;
declare function bga_format(text: string, replacements: Record<string, (value: string) => string>): string;
declare const dojo: any;
declare function importEsmLib(library: string, version: string): Promise<any>;
declare const g_gamethemeurl: string;
declare const g_replayFrom: unknown;
declare const g_archive_mode: unknown;
declare const getLibUrl: (library: string, version: string) => string;
declare const CuttleCards: any;
declare const CuttlePlayers: any;
declare const CuttleRules: any;
declare const CuttleStates: any;

interface Window {
	gameui: any;
}
