-- Why a question that went to the Bonsai planner was answered by the rules (timeout, schema, no_symbol_plan...).
-- NULL when the planner was off or its plan answered; the engine column alone cannot tell those apart.
ALTER TABLE chat_messages ADD COLUMN planner_fallback text;
