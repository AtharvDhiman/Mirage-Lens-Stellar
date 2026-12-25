// Render a fictional merchant approval and a repeated receipt locally.
// They follow the exact file validation and OCR path used for a real upload.
export async function exampleSet() {
  async function receipt(title: string, value: string) {
    const c = document.createElement('canvas')
    c.width = 980
    c.height = 248
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = '#36383c'
    ctx.font = 'bold 26px Arial'
    ctx.fillText('FICTIONAL RECEIPT', 50, 60)
    ctx.font = 'bold 46px Arial'
    ctx.fillText(title + '  ' + value + ' XLM', 50, 140)
    ctx.font = '26px Arial'
    ctx.fillText('Stellar Testnet', 50, 205)
    const file = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/png'))
    if (!file) throw Error()
    return new File([file], 'fictional.png', { type: 'image/png' })
  }
  const approval = await receipt('Refund approved', '40')
  const paid = await receipt('Refund paid', '25')
  return [approval, paid, paid]
}
