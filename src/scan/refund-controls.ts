// Navigation words describe access to a refund action. A payment state on
// the same line can belong to the purchase or to a UI label instead.
export function refundControls(line: string) {
  const text = line.toLowerCase().replace(/[-–—_\s]+/g, ' ')
  if (!/\b(?:refunds?|reimbursements?|money back)\b/.test(text)) return false
  return (
    /\b(?:links?|hyperlinks?|buttons?|icons?|forms?|menus?|tabs?|drop ?downs?|toggles?|checkbox(?:es)?|shortcuts?|widgets?|portals?|dialogs?|pop ?ups?)\b/.test(
      text,
    ) ||
    /\b(?:click|tap|press|select|choose|swipe|navigate to|go to|hover over|visit)\b/.test(text) ||
    /\b(?:refund|reimbursement) (?:request |tracking |status )?(?:option|screen|page|banner|tool)\b/.test(
      text,
    )
  )
}
