import { createRegistry, type ComponentDef } from '../registry'
import { currentSource } from './currentSource'
import { ground } from './ground'
import { resistor } from './resistor'
import { voltageSource } from './voltageSource'

/** Every built-in component type, in palette order. Add new component modules here. */
export const builtInComponents: readonly ComponentDef[] = [resistor, voltageSource, currentSource, ground]

export const defaultRegistry = createRegistry(builtInComponents)

export { currentSource, ground, resistor, voltageSource }
