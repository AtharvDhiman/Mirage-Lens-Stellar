import deployment from '../deployments/testnet.json'

export const contractLink = 'https://stellar.expert/explorer/testnet/contract/' + deployment.contract

export const isId = (id: string) => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)
