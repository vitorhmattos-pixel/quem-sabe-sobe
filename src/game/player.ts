export interface Player {
    id: string
    name: string
    position: number
    score: number
}

export function createPlayer(
    id: string,
    name: string,
    position: number = 0,
): Player {
    return {
        id,
        name,
        position,
        score: 0,
    }
}

export function movePlayer(
    player: Player,
    position: number,
): Player {
    if (position < 0) {
        throw new Error('A posição não pode ser negativa')
    }

    return {
        ...player,
        position,
    }
}

export function addScore(
    player: Player,
    points: number,
): Player {
    if (points < 0) {
        throw new Error('A pontuação adicionada não pode ser negativa')
    }

    return {
        ...player,
        score: player.score + points,
    }
}

export function applyRoundScore(
    player: Player,
    roundScore: number,
): Player {
    if (roundScore < 0) {
        throw new Error('A pontuação da rodada não pode ser negativa')
    }

    return {
        ...player,
        score: player.score + roundScore,
    }
}