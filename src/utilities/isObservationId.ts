// A UUID, the only id format the obs API accepts
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const isObservationId = (id: string): boolean => UUID.test(id)
