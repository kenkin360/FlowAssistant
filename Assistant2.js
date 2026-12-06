var Assistant2=Function.extend(Participant, function () {
	var _=this(Assistant2);
	Assistant2=_[Assistant2];

	function Assistant2(execute, requestOptions, attachment, bootstrapDirective, runScript) {
		_['base'].call(this, 'assistant');
		let $this=_(this);
		$this.m_execute=execute;
		$this.m_requestOptions=requestOptions;
		$this.m_attachment=attachment;
		$this.m_runScript=runScript;
		$this.m_memo=new CognitiveMemo(bootstrapDirective??Assistant2.DefaultBootstrapDirective());
	}

	Assistant2.DefaultBootstrapDirective=function () {
		return `
我可直接使用已載入類型的名稱；globalThis 指向載入這些類型的外層環境。
我知道已載入的功能直接呼叫；未載入的功能才按需安裝，而不需要重複呼叫 Modules.Install 載入原始碼相同的模組，例如專案的 extensions 已預先備有 DrawRectangle、Upscale、ExecuteScript 等功能，若還未安裝我會在第一次需要用到時安裝。
若要透過 Modules 呼叫該類型，公開靜態 Run(args)。
需要還原上一個模組安裝版本時，我會使用 Modules.Rollback。
`;
	};

	_['public'].Process=function (message, messages, turn, reply) {
		let context=new ContextRecord('conversation', message, messages);
		return this.Consult(context, turn, reply
			, (response, result) => reply(response, _(this).m_attachment(result)));
	};

	_['public'].Start=function () {
		return Promise.resolve();
	};

	_['public'].Notify=function (event, value, messages, turn, reply, complete) {
		if (null==value) {
			return Promise.resolve();
		}
		let context=new ContextRecord('notification', null, messages);
		context.Event=event;
		context.Value=value;
		return this.Consult(context, turn, reply, complete);
	};

	_['public'].Consult=function (context, turn, reply, complete) {
		_(this).m_memo.BeginTurn();
		return _(this).Resolve(new TurnState(context, turn?.signal??null, reply, complete));
	};

	_['public'].GetKernelInstruction=function () {
		return `
我每次輸出一段可作為 Function 本體執行的 JavaScript 程式碼，以 return 交付最終字串或 {reply, attachment}。系統預設完成這一次執行。
我需要未來的我理解執行結果後才能繼續時，以 ctx.plan({steps: [...], reason: '延續理由'}) 預測直到完成的步驟，在前面的步驟 return ctx.next(結果)。我可根據後續取得的結果調整計畫。
我透過 ctx.invoke(methodName, args, previous) 呼叫功能，透過 ctx.say(text, attachment) 傳送進度；previous 預設沿用前次執行結果。
我透過 ctx.memo.directive.get() / set(text)、ctx.memo.longTerm.learn(key, value) / forget(key) / done(id, summary) / hasDone(id) / deadEnd(approach, reason) / pruneDeadEnds(indices)、ctx.memo.hot.set(key, value, ttlTurns) / remove(key)、ctx.memo.context.select({recentCount, archiveIds}) 保存我選擇的資訊。我以 ctx.archive.count / get(index) / range(from, to) / search(keyword) 查詢歷史，並可使用 ctx.log(...)、ctx.budget.retriesLeft、ctx.control.setRetriesLeft(n) 與 ctx.signal。
`;
	};

	_['protected'].Resolve=async function (turn) {
		let $this=_(this);
		if (true===turn.Signal?.aborted) {
			return null;
		}
		if ((turn.Retrial.Left<1)||(turn.Generations>=24)) {
			return $this.CompleteFailure(turn);
		}
		turn.Generations+=1;
		let request;
		let raw;
		try {
			request=await $this.BuildRequest(turn);
			if (true===turn.Signal?.aborted) {
				return null;
			}
			if (0===request.Prompt.length) {
				return null;
			}
			raw=(await Flow.generate.text(request.Prompt, JSON.parse(JSON.stringify(request.Options))))?.text;
			if (true===turn.Signal?.aborted) {
				return null;
			}
		}
		catch (error) {
			let message=String(error?.message??error?.code??error?.name??error);
			ThrowHelper.Report(new Error(message), 'Assistant2 request failed:');
			turn.Retrial=new Retry(turn.Retrial.Left-1, null, message, []);
			return $this.Resolve(turn);
		}
		console.log('Assistant2 response:', raw);
		let code=Assistant2.StripCodeFence(raw);
		let script=`
			let ctx=Object.create(args.context);
			ctx.plan=(...values) => args.context.plan(...values);
			ctx.next=(...values) => args.context.next(...values);
			ctx.invoke=(...values) => {
				let invoked=Promise.resolve(args.context.invoke(...values));
				invoked.catch((error) => args.context.log(error?.message??String(error)));
				return invoked;
			};
			ctx.say=(...values) => args.context.say(...values);
			ctx.log=(...values) => args.context.log(...values);
			return (function (ctx) {
			${code}
			}).call(this, ctx);
		`;
		let logs=[];
		let context=new ExecutionContext($this.m_execute, $this.m_memo, turn, logs);
		try {
			let execution=await $this.m_runScript(script, context);
			if (true===turn.Signal?.aborted) {
				return null;
			}
			if (false===execution.success) {
				return $this.Retry(turn, code, String(execution.stack??execution.error), logs);
			}
			let returned=await execution.result;
			if (true===turn.Signal?.aborted) {
				return null;
			}
			if (null===turn.Plan) {
				turn.Plan=new ExecutionPlan(['Complete the current request']);
			}
			if (returned instanceof Continuation) {
				if (true===turn.Plan.IsLastStep()) {
					return $this.Retry(turn, code, 'The last step cannot call ctx.next.', logs);
				}
				turn.Plan.Findings.push(new Finding(turn.Plan.Steps[turn.Plan.CurrentIndex], returned.Data));
				turn.Plan.CurrentIndex+=1;
				turn.Retrial=new Retry(3);
				return $this.Resolve(turn);
			}
			if (false===turn.Plan.IsLastStep()) {
				return $this.Retry(turn, code, 'An unfinished plan must return ctx.next.', logs);
			}
			if (null==returned) {
				return $this.Retry(turn, code, 'The last step must return a reply.', logs);
			}
			let outcome=Assistant2.NormalizeOutcome(returned, $this.m_memo.GetLastResult());
			turn.Complete?.(new Response(outcome.Reply), outcome.Result);
			return outcome.Result;
		}
		catch (error) {
			if (true===turn.Signal?.aborted) {
				return null;
			}
			ThrowHelper.Report(error, 'Assistant2 execution failed:');
			return $this.Retry(turn, code, String(error?.stack??error?.message??error), logs);
		}
	};

	_['protected'].Retry=function (turn, code, error, logs) {
		turn.Retrial=new Retry(turn.Retrial.Left-1, code, error, logs);
		return _(this).Resolve(turn);
	};

	_['protected'].CompleteFailure=async function (turn) {
		let $this=_(this);
		let summary=await $this.ExplainFailure(turn);
		if (true===turn.Signal?.aborted) {
			return null;
		}
		turn.Complete?.(new Response(summary), null);
		return null;
	};

	_['protected'].BuildRequest=async function (turn) {
		let $this=_(this);
		let context=turn.Context;
		let snapshot=$this.m_memo.Snapshot();
		let prompt='';
		let options=new Options();
		let parts=[this.GetKernelInstruction()];
		let data={Turn:snapshot.Turn};
		if (snapshot.SelfDirective.length>0) {
			parts.push(snapshot.SelfDirective);
		}
		if ((snapshot.LongTerm.Facts.length>0)
			|| (snapshot.LongTerm.Milestones.length>0)
			|| (snapshot.LongTerm.DeadEnds.length>0)) {
			data.LongTerm=snapshot.LongTerm;
		}
		if (snapshot.Hot.length>0) {
			data.Hot=snapshot.Hot;
		}
		if (context.Kind==='conversation') {
			let prior=context.Messages.filter((entry) => entry!==context.Message);
			let selected=new Set(snapshot.ContextPolicy.ArchiveIds.filter((index) => index<prior.length));
			let start=Math.max(0, prior.length-snapshot.ContextPolicy.RecentCount);
			for (let index=start; index<prior.length; index++) {
				selected.add(index);
			}
			let history=[...selected].sort((left, right) => left-right).map((index) => {
				let message=prior[index];
				let entry={Index:index, Sender:message.Sender, Text:message.Text};
				if (null!=message.Attachment) {
					entry.Attachment=message.Attachment;
				}
				return entry;
			});
			if (prior.length>0) {
				data.Archive={Count:prior.length};
				if (history.length>0) {
					data.Archive.Messages=history;
				}
			}
			if (null!=context.Message.Attachment) {
				data.Attachment=context.Message.Attachment;
			}
			if (context.Message.Sender==='external') {
				prompt=context.Message.Text;
			}
			else {
				data.InternalMessage=context.Message.Text;
			}
		}
		else {
			prompt=JSON.stringify(context.Value)??'';
			data.Notification={Event:context.Event, ArchiveCount:context.Messages?.length??0};
		}
		let additional=await $this.m_requestOptions(context.Message?.Attachment??context.Value);
		if (null!=additional?.media) {
			data.Media=additional.media;
		}
		Object.assign(options, additional);
		delete options.media;
		if (null!==turn.Plan) {
			data.Plan={Steps:turn.Plan.Steps, CurrentIndex:turn.Plan.CurrentIndex
				, Reason:turn.Plan.Reason, Findings:turn.Plan.Findings};
		}
		if (snapshot.Trace.length>0) {
			data.Trace=snapshot.Trace;
		}
		if (null!==turn.Retrial.Error) {
			data.Retry={Left:turn.Retrial.Left, Error:turn.Retrial.Error
				, Logs:turn.Retrial.Logs, Code:turn.Retrial.Code};
		}
		parts.push(JSON.stringify(data));
		options.systemInstruction=parts.join('\n\n');
		return new Request(prompt, options);
	};

	_['protected'].ExplainFailure=function (turn) {
		return 'Unable to complete the request. See Debug for the error details.';
	};

	Assistant2.StripCodeFence=function (value) {
		let code=String(value??'').trim();
		let match=/^```(?:javascript|js)?\s*\n([\s\S]*?)\n```$/i.exec(code);
		return null===match?code:match[1];
	};

	Assistant2.NormalizeOutcome=function (value, previous) {
		if (value instanceof Media) {
			return new Outcome('', value);
		}
		if (undefined!==value?.reply) {
			return new Outcome(String(value.reply??''), value.attachment??previous);
		}
		return new Outcome(String(value), previous);
	};

	_['protected'].m_execute=null;
	_['protected'].m_requestOptions=null;
	_['protected'].m_attachment=null;
	_['protected'].m_runScript=null;
	_['protected'].m_memo=null;

	var ContextRecord=Function.extend(Object, function () {
		var _=this(ContextRecord);
		ContextRecord=_[ContextRecord];

		function ContextRecord(kind, message, messages) {
			_['base'].apply(this, arguments);
			this.Kind=kind;
			this.Message=message??null;
			this.Messages=messages??[];
		}

		_['public'].Kind='';
		_['public'].Message=null;
		_['public'].Messages=null;
		_['public'].Language=null;
		_['public'].Event=null;
		_['public'].Value=null;
	});

	var Request=Function.extend(Object, function () {
		var _=this(Request);
		Request=_[Request];

		function Request(prompt, options) {
			_['base'].apply(this, arguments);
			this.Prompt=prompt;
			this.Options=options;
		}

		_['public'].Prompt='';
		_['public'].Options=null;
	});

	var Options=Function.extend(Object, function () {
		var _=this(Options);
		Options=_[Options];

		function Options(instruction) {
			_['base'].apply(this, arguments);
			this.systemInstruction=instruction;
		}

		_['public'].systemInstruction='';
		_['public'].images=undefined;
		_['public'].videos=undefined;
	});

	var Response=Function.extend(Object, function () {
		var _=this(Response);
		Response=_[Response];

		function Response(reply) {
			_['base'].apply(this, arguments);
			this.Reply=reply;
		}

		_['public'].Reply='';
	});

	var Outcome=Function.extend(Object, function () {
		var _=this(Outcome);
		Outcome=_[Outcome];

		function Outcome(reply, result) {
			_['base'].apply(this, arguments);
			this.Reply=reply;
			this.Result=result;
		}

		_['public'].Reply='';
		_['public'].Result=null;
	});

	var TurnState=Function.extend(Object, function () {
		var _=this(TurnState);
		TurnState=_[TurnState];

		function TurnState(context, signal, reply, complete) {
			_['base'].apply(this, arguments);
			this.Context=context;
			this.Signal=signal;
			this.Reply=reply;
			this.Complete=complete;
			this.Plan=null;
			this.Retrial=new Retry(3);
			this.Generations=0;
		}

		_['public'].Context=null;
		_['public'].Signal=null;
		_['public'].Reply=null;
		_['public'].Complete=null;
		_['public'].Plan=null;
		_['public'].Retrial=null;
		_['public'].Generations=0;
	});

	var Retry=Function.extend(Object, function () {
		var _=this(Retry);
		Retry=_[Retry];

		function Retry(left, code, error, logs) {
			_['base'].apply(this, arguments);
			this.Left=left;
			this.Code=code??null;
			this.Error=error??null;
			this.Logs=logs??[];
		}

		_['public'].Left=0;
		_['public'].Code=null;
		_['public'].Error=null;
		_['public'].Logs=null;
	});

	var ExecutionPlan=Function.extend(Object, function () {
		var _=this(ExecutionPlan);
		ExecutionPlan=_[ExecutionPlan];

		function ExecutionPlan(steps, reason) {
			_['base'].apply(this, arguments);
			this.Steps=steps;
			this.Reason=reason??'';
			this.CurrentIndex=0;
			this.Findings=[];
		}

		_['public'].IsLastStep=function () {
			return this.CurrentIndex===this.Steps.length-1;
		};

		_['public'].Steps=null;
		_['public'].Reason='';
		_['public'].CurrentIndex=0;
		_['public'].Findings=null;
	});

	var Finding=Function.extend(Object, function () {
		var _=this(Finding);
		Finding=_[Finding];

		function Finding(step, data) {
			_['base'].apply(this, arguments);
			this.Step=step;
			this.Data=data;
		}

		_['public'].Step='';
		_['public'].Data=null;
	});

	var Continuation=Function.extend(Object, function () {
		var _=this(Continuation);
		Continuation=_[Continuation];

		function Continuation(data) {
			_['base'].apply(this, arguments);
			this.Data=data;
		}

		_['public'].Data=null;
	});

	var ExecutionContext=Function.extend(Object, function () {
		var _=this(ExecutionContext);
		ExecutionContext=_[ExecutionContext];

		function ExecutionContext(execute, memo, turn, logs) {
			_['base'].apply(this, arguments);
			let $this=_(this);
			$this.m_execute=execute;
			$this.m_memo=memo;
			$this.m_turn=turn;
			$this.m_logs=logs;
			this.signal=turn.Signal;
			this.attachment=turn.Context.Message?.Attachment??turn.Context.Value??null;
			this.budget=new Budget(turn.Retrial.Left);
			this.control=new Control(turn);
			this.memo=new MemoAccess(memo);
			this.archive=new ArchiveAccess(turn.Context.Messages.filter((entry) => entry!==turn.Context.Message));
		}

		_['protected'].EnsureActive=function () {
			if (true===_(this).m_turn.Signal?.aborted) {
				throw new Error('Aborted by user.');
			}
		};

		_['public'].plan=function (definition) {
			_(this).EnsureActive();
			let steps=definition?.steps;
			let reason=definition?.reason;
			if ((false===Array.isArray(steps))||(steps.length<1)||(steps.length>6)) {
				throw new Error('A plan must contain one to six steps.');
			}
			if (steps.length>1) {
				if (0===String(reason??'').trim().length) {
					throw new Error('A multistep plan needs a reason.');
				}
			}
			let turn=_(this).m_turn;
			if (null===turn.Plan) {
				turn.Plan=new ExecutionPlan(steps.slice(), reason);
			}
			else if (turn.Plan.CurrentIndex===0) {
				turn.Plan=new ExecutionPlan(steps.slice(), reason);
			}
			else if (JSON.stringify(turn.Plan.Steps)!==JSON.stringify(steps)) {
				let findings=turn.Plan.Findings;
				turn.Plan=new ExecutionPlan(steps.slice(), reason);
				turn.Plan.Findings=findings;
			}
		};

		_['public'].next=function (data) {
			_(this).EnsureActive();
			return new Continuation(data??null);
		};

		_['public'].invoke=async function (methodName, args, previous) {
			_(this).EnsureActive();
			let $this=_(this);
			let memo=$this.m_memo;
			let input=undefined===previous?memo.GetLastResult():previous;
			try {
				let result=await $this.m_execute(methodName, args, input);
				memo.RecordInvocation(methodName, result, false);
				$this.EnsureActive();
				return result;
			}
			catch (error) {
				memo.RecordInvocation(methodName, error?.message??String(error), true);
				throw error;
			}
		};

		_['public'].say=function (value, attachment) {
			_(this).EnsureActive();
			_(this).m_turn.Reply?.(new Response(String(value??'')), attachment??null);
		};

		_['public'].log=function (...values) {
			_(this).m_logs.push(values.map((value) => {
				try {
					return JSON.stringify(value)??String(value);
				}
				catch (error) {
					return String(value);
				}
			}).join(' '));
		};

		_['public'].signal=null;
		_['public'].attachment=null;
		_['public'].budget=null;
		_['public'].control=null;
		_['public'].memo=null;
		_['public'].archive=null;
		_['protected'].m_execute=null;
		_['protected'].m_memo=null;
		_['protected'].m_turn=null;
		_['protected'].m_logs=null;
	});

	var Budget=Function.extend(Object, function () {
		var _=this(Budget);
		Budget=_[Budget];

		function Budget(left) {
			_['base'].apply(this, arguments);
			this.retriesLeft=left;
		}

		_['public'].retriesLeft=0;
	});

	var Control=Function.extend(Object, function () {
		var _=this(Control);
		Control=_[Control];

		function Control(turn) {
			_['base'].apply(this, arguments);
			_(this).m_turn=turn;
		}

		_['public'].setRetriesLeft=function (value) {
			if (Number.isInteger(value)) {
				if (value>=0) {
					if (value<=5) {
						_(this).m_turn.Retrial.Left=value;
					}
				}
			}
		};

		_['protected'].m_turn=null;
	});

	var MemoAccess=Function.extend(Object, function () {
		var _=this(MemoAccess);
		MemoAccess=_[MemoAccess];

		function MemoAccess(memo) {
			_['base'].apply(this, arguments);
			this.directive=new DirectiveAccess(memo);
			this.longTerm=new LongTermAccess(memo);
			this.hot=new HotAccess(memo);
			this.context=new ContextAccess(memo);
			_(this).m_memo=memo;
		}

		_['public'].snapshot=function () {
			return _(this).m_memo.Snapshot();
		};

		_['public'].directive=null;
		_['public'].longTerm=null;
		_['public'].hot=null;
		_['public'].context=null;
		_['protected'].m_memo=null;
	});

	var DirectiveAccess=Function.extend(Object, function () {
		var _=this(DirectiveAccess);
		DirectiveAccess=_[DirectiveAccess];

		function DirectiveAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].get=function () {
			return _(this).m_memo.GetDirective();
		};

		_['public'].set=function (value) {
			_(this).m_memo.SetDirective(value);
		};

		_['protected'].m_memo=null;
	});

	var LongTermAccess=Function.extend(Object, function () {
		var _=this(LongTermAccess);
		LongTermAccess=_[LongTermAccess];

		function LongTermAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].learn=function (key, value) {
			_(this).m_memo.Learn(key, value);
		};

		_['public'].forget=function (key) {
			_(this).m_memo.Forget(key);
		};

		_['public'].done=function (id, summary) {
			_(this).m_memo.MarkDone(id, summary);
		};

		_['public'].hasDone=function (id) {
			return _(this).m_memo.HasDone(id);
		};

		_['public'].deadEnd=function (approach, reason) {
			_(this).m_memo.RecordDeadEnd(approach, reason);
		};

		_['public'].pruneDeadEnds=function (indices) {
			_(this).m_memo.PruneDeadEnds(indices);
		};

		_['protected'].m_memo=null;
	});

	var HotAccess=Function.extend(Object, function () {
		var _=this(HotAccess);
		HotAccess=_[HotAccess];

		function HotAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].set=function (key, value, ttlTurns) {
			_(this).m_memo.SetHot(key, value, ttlTurns);
		};

		_['public'].remove=function (key) {
			_(this).m_memo.RemoveHot(key);
		};

		_['protected'].m_memo=null;
	});

	var ContextAccess=Function.extend(Object, function () {
		var _=this(ContextAccess);
		ContextAccess=_[ContextAccess];

		function ContextAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].select=function (policy) {
			_(this).m_memo.SetContextPolicy(policy?.recentCount, policy?.archiveIds);
		};

		_['protected'].m_memo=null;
	});

	var ArchiveAccess=Function.extend(Object, function () {
		var _=this(ArchiveAccess);
		ArchiveAccess=_[ArchiveAccess];

		function ArchiveAccess(messages) {
			_['base'].apply(this, arguments);
			_(this).m_messages=messages;
			this.count=messages.length;
		}

		_['public'].get=function (index) {
			return _(this).m_messages[index]??null;
		};

		_['public'].range=function (from, to) {
			return _(this).m_messages.slice(from, to);
		};

		_['public'].search=function (keyword) {
			let query=String(keyword??'').toLowerCase();
			return _(this).m_messages.map((message, index) => new ArchiveHit(index, message))
				.filter((entry) => entry.text.toLowerCase().includes(query));
		};

		_['public'].count=0;
		_['protected'].m_messages=null;
	});

	var ArchiveHit=Function.extend(Object, function () {
		var _=this(ArchiveHit);
		ArchiveHit=_[ArchiveHit];

		function ArchiveHit(index, message) {
			_['base'].apply(this, arguments);
			this.index=index;
			this.sender=message.Sender;
			this.text=message.Text;
			this.hasAttachment=null!=message.Attachment;
		}

		_['public'].index=0;
		_['public'].sender='';
		_['public'].text='';
		_['public'].hasAttachment=false;
	});
});
