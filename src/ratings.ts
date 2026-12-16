import snapshot from '../content/ratings.json'

export const { apple, spotify, asOf } = snapshot
export const totalRatings = spotify.count + apple.count
export const listenerScore = ((spotify.score * spotify.count + apple.score * apple.count) / totalRatings).toFixed(1)
