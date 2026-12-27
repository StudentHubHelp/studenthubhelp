-- Keep claim RPCs under caller RLS; authorization is enforced by policies and explicit role checks.
alter function public.submit_owner_claim_request(text,text,text,text,text,text,text,text,text)
  security invoker;

alter function public.admin_review_claim_request(bigint,text,text)
  security invoker;
