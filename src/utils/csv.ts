import { csvCell } from '@/utils/format'

/** Скачивание таблицы в CSV (разделитель `;`, UTF-8 с BOM — как в макете). */
export function downloadCsv(filename: string, rows: unknown[][]): void {
  const csv = '\ufeff' + rows.map((row) => row.map(csvCell).join(';')).join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
