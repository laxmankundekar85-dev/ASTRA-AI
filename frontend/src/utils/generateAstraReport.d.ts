export interface AstraReportKpi {
  label: string;
  value: string;
  sub?: string;
}

export interface AstraReportTable {
  title: string;
  head: string[];
  body: Array<Array<string | number>>;
}

export interface AstraReportPayload {
  moduleName: string;
  reportTitle?: string;
  statusLabel?: string;
  location?: string;
  coordinates?: string;
  polygonSummary?: string;
  providers?: string[];
  kpis?: AstraReportKpi[];
  tables?: AstraReportTable[];
  recommendations?: string[];
  advisoryTitle?: string;
  advisoryText?: string;
  filenamePrefix?: string;
}

export function generateAstraReport(payload: AstraReportPayload): void;
