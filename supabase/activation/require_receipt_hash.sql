-- Separate, coordinated cutover only after every payment reviewer uses hashed verification.
-- Keep legacy approvals available until this step. Never run on dashboard startup.
create trigger require_receipt_verification_hash before update on public.order_transfers for each row execute function overback_private.require_receipt_verification_hash();
