-- Role consolidation, contract step (owner decision 2026-12-09): only investor and admin. Adding the constraint checks every
-- existing row, so this fails and changes nothing while any account still holds retail, trader or analyst: run
-- deploy/roles-to-investor.sh (and the approved analyst deletion) first.
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('investor', 'admin'));
