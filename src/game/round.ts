export type RoundType =
  | 'multiple_choice'
  | 'anagram'
  | 'image'
  | 'warming_up'
  | 'final'

export interface RoundState {
  type: RoundType
  totalItems: number
  currentItem: number
  processedItems: number
  allPlayersPositioned: boolean
  resultsPresented: boolean
}

export function isRoundFinished(round: RoundState): boolean {
  switch (round.type) {
    case 'multiple_choice':
    case 'anagram':
    case 'image':
      return (
        round.processedItems >= round.totalItems &&
        round.currentItem >= round.totalItems
      )

    case 'warming_up':
      return round.allPlayersPositioned

    case 'final':
      return round.resultsPresented

    default:
      return false
  }
}