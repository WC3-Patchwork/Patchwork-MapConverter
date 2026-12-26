import { type integer } from '../wc3maptranslator/CommonInterfaces'

interface TargetProfile {
  editorVersion: integer
  impFormatVersion: integer
  wtgFormatVersion: integer
  wtgFormatSubversion: integer
  wtgVariableFormatVersion: integer
  wctFormatVersion: integer
  wctFormatSubversion: integer
  w3iFormatVersion: integer
  w3fFormatVersion: integer | undefined
  objectFormatVersion: integer
  w3eFormatVersion: integer
  wpmFormatVersion: integer
  mmpFormatVersion: integer
  unitsDooFormatVersion: integer
  unitsDooFormatSubversion: integer
  dooFormatVersion: integer
  dooFormatSubversion: integer | undefined
  specialDooFormatVersion: integer | undefined
  w3rFormatVersion: integer
  w3cFormatVersion: integer
  w3sFormatVersion: integer
  w3lFormatVersion: integer | undefined
  w3grpFormatVersion: integer | undefined
}
export type { TargetProfile }