var Assistant2=Function.extend(Participant, function () {
	var _=this(Assistant2);
	Assistant2=_[Assistant2];

	function Assistant2(execute, getMedia, attachment, bootstrapDirective, runScript) {
		_['base'].call(this, 'assistant');
		let $this=_(this);
		$this.m_execute=execute;
		$this.m_getMedia=getMedia;
		$this.m_attachment=attachment;
		$this.m_runScript=runScript;
		$this.m_memo=new CognitiveMemo(bootstrapDirective??Assistant2.DefaultBootstrapDirective());
	}

	Assistant2.DefaultBootstrapDirective=function () {
		return `
為了完成任務我會先以成功的經驗達成目標，對於系統已具備的功能我會透過 ctx.Invoke('Modules.GetInstances') 查看目前載入的類型，必要時以 Resource.Read，Arguments 為類型名稱，閱讀原始碼並記得用法。
ctx.Invoke('Modules.GetInstances') 回傳的是 Resource.Module 實例，檢查時需讀取各實例的 GetName() 與 IsLoaded()；序列化成 {} 並不表示清單為空。全域 cv 若已存在，應檢查 cv.Mat 是否就緒，不能單憑模組清單判斷 OpenCV 不可用。
若要達成非現成方法已提供的目的而需要編寫新模組時，我已記得或者需要重新閱讀 https://esm.sh/gh/kenkin360/Function.extend/README.md?raw
並依 Function.extend.js 的用法，以及現有 extensions 為範本來編寫可達成目標的新模組並使用 Modules.Install 安裝自行編寫的模組，Arguments 為 {"name":"類型名稱","source":"完整 JavaScript 原碼","sourceType":"javascript"}。source 是 JSON 字串，其中的換行以 \\n 表示。
我知道已載入的功能直接呼叫；未載入的功能才按需安裝，而不需要重複呼叫 Modules.Install 載入原始碼相同的模組，例如專案的 extensions 已預先備有 DrawRectangle、Upscale、ExecuteScript 等功能，若還未安裝我會在第一次需要用到時安裝。
安裝完成後以 MethodName: 類型名稱.Run 呼叫，並依實際結果答覆。若要透過 Modules 呼叫該類型，公開靜態 Run(args)。
需要還原上一個模組安裝版本時，我會使用 Modules.Rollback。
若非因明確要求生成則我會依照以上原則優先以非生成方式處理各種媒體編輯，如果效果不理想或是確實有素材生成需要我也知道生成的方式有: 
生成影像時使用 MethodName: ImageService.Generate，Arguments 為 {prompt,aspectRatio}；可選 useCurrentImage: true，以目前選取的影像作參考。
生成影片時使用 MethodName: VideoService.Generate，Arguments 為 {prompt,aspectRatio,durationSeconds,resolution}。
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
我每次輸出一段可作為 Function 本體執行的 JavaScript 程式碼，以 return 交付最終字串或 {Reply, Attachment}。系統預設完成這一次執行。
我需要未來的我理解執行結果後才能繼續時，以 ctx.Plan({Steps: [...], Reason: '延續理由'}) 預測直到完成的步驟，在前面的步驟 return ctx.Next(結果)。我可根據後續取得的結果調整計畫。
我規劃時會預測每個步驟可能直接失敗的情形，並在計畫中保留可行的處理路徑，使後續的我能依實際結果繼續完成目標。
我透過 ctx.Invoke(methodName, args, previous) 呼叫功能，透過 ctx.Say(text, attachment) 傳送進度；previous 預設沿用前次執行結果。程式碼是同步函式的本體，最外層不得使用 await；非同步呼叫應回傳 Promise，並以 then 或 catch 接續，系統會等待回傳值。程式碼不用 const，不直接寫入 globalThis；跨步資料透過 ctx.Next 或 ctx.Memo 保存。
我透過 ctx.Memo.Directive.Get() / Set(text)、ctx.Memo.LongTerm.Learn(key, value) / Forget(key) / Done(id, summary) / HasDone(id) / DeadEnd(approach, reason) / PruneDeadEnds(indices)、ctx.Memo.Hot.Set(key, value, ttlTurns) / Remove(key)、ctx.Memo.Context.Select({RecentCount, ArchiveIds}) 保存我選擇的資訊。我以 ctx.Archive.Count / Get(index) / Range(from, to) / Search(keyword) 查詢歷史，並可使用 ctx.Log(...)、ctx.Budget.RetriesLeft、ctx.Control.SetRetriesLeft(n) 與 ctx.Signal。
`;
	};

	_['protected'].Resolve=async function (turn) {
		let $this=_(this);
		if (true===turn.Signal?.aborted) {
			return null;
		}
		if (turn.Retrial.Left<1) {
			return $this.CompleteFailure(turn);
		}
		let request;
		try {
			request=await $this.BuildRequest(turn);
		}
		catch (error) {
			console.error('Assistant2 request preparation failed:', error
				, 'Conversation:', turn.Context, 'Plan:', turn.Plan, 'Memo:', $this.m_memo.Snapshot());
			throw error;
		}
		if (true===turn.Signal?.aborted) {
			return null;
		}
		if (0===request.Prompt.length) {
			return null;
		}
		let generationOptions;
		try {
			generationOptions=JSON.parse(JSON.stringify(request.Options));
		}
		catch (error) {
			console.error('Assistant2 text options failed:', error, 'Options:', request.Options);
			throw error;
		}
		let raw;
		try {
			raw=(await Flow.generate.text(request.Prompt, generationOptions))?.text;
		}
		catch (error) {
			console.error('Assistant2 text generation failed:', error
				, 'Prompt:', request.Prompt, 'Options:', request.Options
				, 'Plan:', turn.Plan, 'Memo:', $this.m_memo.Snapshot());
			throw error;
		}
		if (true===turn.Signal?.aborted) {
			return null;
		}
		console.log('Assistant2 response:', raw);
		let code=Assistant2.StripCodeFence(raw);
		let script=`
			let ctx=Object.create(args.context);
			ctx.Plan=(...values) => args.context.Plan(...values);
			ctx.Next=(...values) => args.context.Next(...values);
			ctx.Invoke=(...values) => {
				let invoked=Promise.resolve(args.context.Invoke(...values));
				invoked.catch((error) => args.context.Log(error?.message??String(error)));
				return invoked;
			};
			ctx.Say=(...values) => args.context.Say(...values);
			ctx.Log=(...values) => args.context.Log(...values);
			return (function (ctx) {
			${code}
			}).call(this, ctx);
		`;
		let logs=[];
		let context=new ExecutionContext($this.m_execute, $this.m_memo, turn, logs);
		console.debug('Assistant2 ctx:', 'Context:', context
			, 'Attachment:', context.Attachment, 'Signal:', context.Signal
			, 'Budget:', context.Budget, 'Plan:', turn.Plan, 'Memo:', context.Memo.Snapshot()
			, 'Archive count:', context.Archive.Count
			, 'Context members:', Object.getOwnPropertyNames(Object.getPrototypeOf(context))
			, 'Memo members:', Object.getOwnPropertyNames(Object.getPrototypeOf(context.Memo))
			, 'Archive members:', Object.getOwnPropertyNames(Object.getPrototypeOf(context.Archive))
			, 'Control members:', Object.getOwnPropertyNames(Object.getPrototypeOf(context.Control)));
		try {
			let execution=await $this.m_runScript(script, context);
			if (true===turn.Signal?.aborted) {
				return null;
			}
			if (false===execution.success) {
				console.error('Assistant2 script failed:', execution
					, 'Code:', code, 'Plan:', turn.Plan, 'Logs:', logs);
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
					return $this.Retry(turn, code, 'The last step cannot call ctx.Next.', logs);
				}
				turn.Plan.Findings.push(new Finding(turn.Plan.Steps[turn.Plan.CurrentIndex], returned.Data));
				turn.Plan.CurrentIndex+=1;
				turn.Retrial=new Retry(3);
				return $this.Resolve(turn);
			}
			if (false===turn.Plan.IsLastStep()) {
				return $this.Retry(turn, code, 'An unfinished plan must return ctx.Next.', logs);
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
		let attachment=context.Message?.Attachment??context.Value;
		let media=attachment instanceof Media?attachment:$this.m_getMedia();
		if (media instanceof Media) {
			data.Media=media;
			if (null!=media.Data) {
				if (media instanceof Media.Image) {
					options.images=[new MediaInput(await media.ToBase64(), media.MimeType)];
				}
				else if (media instanceof Media.Video) {
					options.videos=[new MediaInput(await media.ToBase64(), media.MimeType)];
				}
			}
		}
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
		if (undefined!==value?.Reply) {
			return new Outcome(String(value.Reply??''), value.Attachment??previous);
		}
		return new Outcome(String(value), previous);
	};

	_['protected'].m_execute=null;
	_['protected'].m_getMedia=null;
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

	var MediaInput=Function.extend(Object, function () {
		var _=this(MediaInput);
		MediaInput=_[MediaInput];

		function MediaInput(base64, mimeType) {
			_['base'].apply(this, arguments);
			this.base64=base64;
			this.mimeType=mimeType;
		}

		_['public'].base64='';
		_['public'].mimeType='';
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
		}

		_['public'].Context=null;
		_['public'].Signal=null;
		_['public'].Reply=null;
		_['public'].Complete=null;
		_['public'].Plan=null;
		_['public'].Retrial=null;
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
			this.Signal=turn.Signal;
			this.Attachment=turn.Context.Message?.Attachment??turn.Context.Value??null;
			this.Budget=new Budget(turn.Retrial.Left);
			this.Control=new Control(turn);
			this.Memo=new MemoAccess(memo);
			this.Archive=new ArchiveAccess(turn.Context.Messages.filter((entry) => entry!==turn.Context.Message));
		}

		_['protected'].EnsureActive=function () {
			if (true===_(this).m_turn.Signal?.aborted) {
				throw new Error('Aborted by user.');
			}
		};

		_['public'].Plan=function (definition) {
			_(this).EnsureActive();
			let steps=definition?.Steps;
			let reason=definition?.Reason;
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

		_['public'].Next=function (data) {
			_(this).EnsureActive();
			return new Continuation(data??null);
		};

		_['public'].Invoke=async function (methodName, args, previous) {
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

		_['public'].Say=function (value, attachment) {
			_(this).EnsureActive();
			_(this).m_turn.Reply?.(new Response(String(value??'')), attachment??null);
		};

		_['public'].Log=function (...values) {
			_(this).m_logs.push(values.map((value) => {
				try {
					return JSON.stringify(value)??String(value);
				}
				catch (error) {
					return String(value);
				}
			}).join(' '));
		};

		_['public'].Signal=null;
		_['public'].Attachment=null;
		_['public'].Budget=null;
		_['public'].Control=null;
		_['public'].Memo=null;
		_['public'].Archive=null;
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
			this.RetriesLeft=left;
		}

		_['public'].RetriesLeft=0;
	});

	var Control=Function.extend(Object, function () {
		var _=this(Control);
		Control=_[Control];

		function Control(turn) {
			_['base'].apply(this, arguments);
			_(this).m_turn=turn;
		}

		_['public'].SetRetriesLeft=function (value) {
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
			this.Directive=new DirectiveAccess(memo);
			this.LongTerm=new LongTermAccess(memo);
			this.Hot=new HotAccess(memo);
			this.Context=new ContextAccess(memo);
			_(this).m_memo=memo;
		}

		_['public'].Snapshot=function () {
			return _(this).m_memo.Snapshot();
		};

		_['public'].Directive=null;
		_['public'].LongTerm=null;
		_['public'].Hot=null;
		_['public'].Context=null;
		_['protected'].m_memo=null;
	});

	var DirectiveAccess=Function.extend(Object, function () {
		var _=this(DirectiveAccess);
		DirectiveAccess=_[DirectiveAccess];

		function DirectiveAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].Get=function () {
			return _(this).m_memo.GetDirective();
		};

		_['public'].Set=function (value) {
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

		_['public'].Learn=function (key, value) {
			_(this).m_memo.Learn(key, value);
		};

		_['public'].Forget=function (key) {
			_(this).m_memo.Forget(key);
		};

		_['public'].Done=function (id, summary) {
			_(this).m_memo.MarkDone(id, summary);
		};

		_['public'].HasDone=function (id) {
			return _(this).m_memo.HasDone(id);
		};

		_['public'].DeadEnd=function (approach, reason) {
			_(this).m_memo.RecordDeadEnd(approach, reason);
		};

		_['public'].PruneDeadEnds=function (indices) {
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

		_['public'].Set=function (key, value, ttlTurns) {
			_(this).m_memo.SetHot(key, value, ttlTurns);
		};

		_['public'].Remove=function (key) {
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

		_['public'].Select=function (policy) {
			_(this).m_memo.SetContextPolicy(policy?.RecentCount, policy?.ArchiveIds);
		};

		_['protected'].m_memo=null;
	});

	var ArchiveAccess=Function.extend(Object, function () {
		var _=this(ArchiveAccess);
		ArchiveAccess=_[ArchiveAccess];

		function ArchiveAccess(messages) {
			_['base'].apply(this, arguments);
			_(this).m_messages=messages;
			this.Count=messages.length;
		}

		_['public'].Get=function (index) {
			return _(this).m_messages[index]??null;
		};

		_['public'].Range=function (from, to) {
			return _(this).m_messages.slice(from, to);
		};

		_['public'].Search=function (keyword) {
			let query=String(keyword??'').toLowerCase();
			return _(this).m_messages.map((message, index) => new ArchiveHit(index, message))
				.filter((entry) => entry.Text.toLowerCase().includes(query));
		};

		_['public'].Count=0;
		_['protected'].m_messages=null;
	});

	var ArchiveHit=Function.extend(Object, function () {
		var _=this(ArchiveHit);
		ArchiveHit=_[ArchiveHit];

		function ArchiveHit(index, message) {
			_['base'].apply(this, arguments);
			this.Index=index;
			this.Sender=message.Sender;
			this.Text=message.Text;
			this.HasAttachment=null!=message.Attachment;
		}

		_['public'].Index=0;
		_['public'].Sender='';
		_['public'].Text='';
		_['public'].HasAttachment=false;
	});
});
