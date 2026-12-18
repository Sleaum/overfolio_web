// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

const save = vi.fn()
const addPage = vi.fn()
vi.mock('html2canvas', () => ({ default: vi.fn(async () => ({ width: 1500, height: 3000, toDataURL: () => 'data:image/jpeg;base64,' })) }))
vi.mock('jspdf', () => ({
  jsPDF: class {
    addImage() {}
    addPage(...args) {
      addPage(...args)
    }
    save(name) {
      save(name)
    }
  },
}))

const { exportPage, pdfExport } = await import('../src/lib/pdfExport.js')

describe('PDF d’une page seule (Annual review)', () => {
  it('photographie la page affichée sans la recharger, en un PDF d’une page, au nom donné', async () => {
    document.body.innerHTML = '<div id="app"><main id="contenu"><h1>Bilan</h1></main></div>'
    const router = { currentRoute: { value: { path: '/charts/annual-review', fullPath: '/charts/annual-review' } }, push: vi.fn() }
    await exportPage(router, 'Overfolio bilan 2025')
    expect(router.push).not.toHaveBeenCalled()
    expect(addPage).not.toHaveBeenCalled()
    expect(save).toHaveBeenCalledWith('Overfolio bilan 2025.pdf')
    expect(pdfExport).toMatchObject({ running: false, total: 1, done: 1, error: '' })
  })
})
