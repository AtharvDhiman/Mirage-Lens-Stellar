import { describe, expect, it } from 'vitest'
import { comparison, parse, references, type Row } from '../src/scan/claims'
import { header, validateBatch } from '../src/scan/images'
import { readFileSync } from 'node:fs'
import { grammar, readVisionStatus, visionFeedback } from '../src/scan/vision-status'

describe('VisionPsy2 status replies', () => {
  const reply = (content: unknown, finish_reason = 'stop', role = 'assistant') => ({
    message: { role, content },
    finish_reason,
  })
  it('allows only complete, single-label assistant responses matching the model grammar', () => {
    for (const label of ['Paid', 'Approved', 'Initiated', 'Failed', 'Reversed', 'Unclear']) {
      expect(grammar).toContain(JSON.stringify(label))
      expect(readVisionStatus({ choices: [reply(label)] })).toBe(label)
    }
  })
  it('withholds a plausible but unsafe Paid answer even when the syntax is valid', () => {
    const denial = visionFeedback({ choices: [reply('Paid')] })
    expect(denial).not.toHaveProperty('result')
    expect(denial.problem).toMatch(/Manual review/)
    expect(visionFeedback({ choices: [reply('Failed')] })).toEqual({ result: 'Failed' })
    expect(visionFeedback({ choices: [] })).not.toHaveProperty('result')
  })
  it('rejects partial, multiple, untrusted, tool and structured replies', () => {
    for (const invalid of [
      null,
      {},
      { choices: [] },
      { choices: [reply('Paid', 'length')] },
      { choices: [reply('Paid', 'stop', 'user')] },
      { choices: [reply('Paid'), reply('Failed')] },
      {
        choices: [
          { message: { content: 'Paid', role: 'assistant', tool_calls: [{}] }, finish_reason: 'stop' },
        ],
      },
      ...[
        'Paid.',
        '\"Paid\"',
        'paid',
        'Paid 15 XLM',
        'Paid\nInitiated',
        '<b>Paid</b>',
        { status: 'Paid' },
        ' '.repeat(1024) + 'Paid',
      ].map((value) => ({ choices: [reply(value)] })),
    ])
      expect(readVisionStatus(invalid)).toBeUndefined()
  })
})

const ledger = { asset: 'XLM', returned: '25', orderId: 'f'.repeat(64), buyer: 'G' + 'A'.repeat(55) }
describe('Document candidates never authorize transfers', () => {
  it.each([
    '1e3 XLM',
    '-1 XLM',
    '12,345 XLM',
    '1.00000001 XLM',
    '1.2.3 XLM',
    '15 XLM 25 USDC',
    '- 1 XLM',
    '1 000 XLM',
    'XLM 15.56789123',
  ])('leaves ambiguous amounts blank · %s', (input) => {
    expect(parse('Paid ' + input).amount).toBe('')
  })
  it.each([
    ['Paid 15 XLM', 'Paid'],
    ['Refund APPROVED XLM 40', 'Approved'],
    ['Transfer not sent 25 XLM', 'Unclear'],
    ['Refund pending 25 XLM', 'Initiated'],
    ['Paid fee 15 XLM', 'Fee'],
    ['Paid balance USDC 25', 'Balance'],
    ['Payment reversed 1 USDC', 'Reversed'],
    ['Refund unsuccessful 40 XLM', 'Failed'],
    ['Purchase paid 100 XLM', 'Purchase'],
    ['UPI paid 25 XLM', 'Other rail'],
    ['Paid 25 USD', 'Other rail'],
  ])('keeps context distinct · %s', (input, expected) => {
    expect(parse(input).status).toBe(expected)
  })
  it('compares an untrusted claim to known and unknown totals exactly', () => {
    expect(comparison(parse('Refund paid 25.0000001 XLM'), ledger)).toContain('0.0000001 XLM above')
    expect(comparison(parse('Credit received XLM 922337203685.4775807'), ledger)).toContain(
      '922337203660.4775807 XLM above',
    )
    expect(comparison(parse('Credit received XLM 922337203685.4775808'), ledger)).toContain(
      'Check the complete',
    )
    expect(comparison(parse('Paid 25 XLM'), { ...ledger, returned: null })).toContain('unavailable')
    expect(comparison(parse('Paid 25 USDC'), ledger)).toContain('Different currency')
    expect(comparison(parse('Paid 25 XLM to GAA…'), ledger)).toContain('Recipient differs')
    expect(comparison(parse('Paid 25 XLM order fff…'), ledger)).toContain('incomplete')
    expect(comparison(parse('Paid 25 XLM order ' + 'a'.repeat(64)), ledger)).toContain('Different order')
    expect(comparison(parse('Paid 25 XLM'), ledger)).toContain('cannot identify')
  })
  it('preserves date, references, possible partial addresses and disagreements', () => {
    const lines: Row[] = [
      'Date 2026-12-22',
      'Order ID abcd…',
      'Order efgh…',
      'Wallet G1234O',
      'Tx 123eee',
      'Refund ref D27',
    ].map((raw) => ({ raw, bbox: null, confidence: 25, claim: parse(raw) }))
    const { result, conflicts } = references(lines)
    expect(result).toMatchObject({
      date: '2026-12-22',
      order: '',
      address: 'G1234O',
      hash: '123eee',
      refund: 'D27',
    })
    expect(conflicts).toEqual(['order'])
  })
})

describe('Bounded image input', () => {
  it('reads PNG and JPEG dimensions before decoding', () => {
    for (const file of ['A.png', 'F.jpg']) {
      const data = Uint8Array.from(readFileSync('fixtures/ocr/' + file))
      expect(header(data.buffer)).toEqual({ w: 900, h: 392 })
      if (file.endsWith('.png')) new DataView(data.buffer).setUint32(16, 65535)
      else {
        const start = data.findIndex((b, i) => b === 255 && data[i + 1] === 0xc0)
        expect(start).toBeGreaterThan(0)
        new DataView(data.buffer).setUint16(start + 7, 65535)
      }
      expect(() => header(data.buffer)).toThrow('8 MP')
    }
  })
  it('rejects invalid magic, truncation and malformed lengths', () => {
    for (const bytes of [
      [0xff, 0xd8, 0xff],
      [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0],
      [71, 73, 70, 56],
    ])
      expect(() => header(Uint8Array.from(bytes).buffer)).toThrow('PNG or JPEG')
  })
  it('enforces per-file, page and combined budgets before processing', () => {
    const large = new File([new Uint8Array(4 * 1024 * 1024)], 'sample')
    const small = new File(['.'], 'small')
    expect(() => validateBatch([], Array(8).fill(large))).not.toThrow()
    expect(() => validateBatch(Array(8).fill(large), [small])).toThrow('32 MiB')
    expect(() => validateBatch([small], Array(12).fill(small))).toThrow('12 images')
    expect(() => validateBatch([], [new File([large, small], 'big')])).toThrow('4 MiB')
  })
})
