INSERT INTO "claim_types" ("type", "code", "label", "description", "fields", "active", "created_at", "updated_at")
VALUES
  (
    'INCIDENT',
    'incident',
    'Incident',
    'Damage to the aircraft, an engine, spares or ground equipment (including FOD).',
    '{"required":["category","registration","aircraftType","description","damageOccurred","injuriesOccurred","authoritiesNotified"]}'::jsonb,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    'MAJOR_LOSS',
    'major_loss',
    'Major Loss',
    'Serious aircraft damage and death or serious injury incident.',
    '{"required":["category","registration","aircraftType","aircraftStatus","description","thirdPartyInvolved","authoritiesNotified"]}'::jsonb,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    'INJURIES',
    'injuries',
    'Injuries',
    'Death or bodily injury to passengers, crew or third parties.',
    '{"required":["injuredRole","numberInjured","severity","description","medicalAttention","authoritiesNotified"]}'::jsonb,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    'LIABILITY',
    'liability',
    'Liability',
    'Third-party property damage, passenger baggage or cargo.',
    '{"required":["thirdPartyName","claimDamage","writtenClaim","legalAction","authoritiesNotified"]}'::jsonb,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  )
ON CONFLICT ("type") DO UPDATE SET
  "code" = EXCLUDED."code",
  "label" = EXCLUDED."label",
  "description" = EXCLUDED."description",
  "fields" = EXCLUDED."fields",
  "active" = true,
  "updated_at" = CURRENT_TIMESTAMP;
