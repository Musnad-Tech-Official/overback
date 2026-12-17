\ir corrected-transfer-fixture.sql
\ir corrected-transfer-refund.sql
rollback to savepoint qa_checkout_completion;
release savepoint qa_checkout_completion;
set constraints all deferred;
\echo 'Checkout completion metadata, support isolation, correction and duplicate hash regression checked'
