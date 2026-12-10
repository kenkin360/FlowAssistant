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
為了完成任務我會先以成功的經驗達成目標，對於系統已具備的功能我會透過 ctx.Invoke('Modules.GetInstances') 查看目前載入的類型，必要時以 Modules.ReadAsync，Arguments 為類型名稱，閱讀原始碼並記得用法。
ctx.Invoke('Modules.GetInstances') 回傳的是 Resource.Module 實例，檢查時需讀取各實例的 GetName() 與 IsLoaded()；序列化成 {} 並不表示清單為空。檢查 OpenCV 時若 Modules.Default.Get('cv') 是 Promise，需由呼叫端等待後再讀取 Mat。
若要達成非現成方法已提供的目的而需要編寫新模組時，我已記得或者需要重新閱讀 https://esm.sh/gh/kenkin360/Function.extend/README.md?raw
並依 Function.extend.js 的用法，以及現有 extensions 為範本來編寫可達成目標的新模組並使用 Modules.InstallAsync 安裝自行編寫的模組，Arguments 為 {"name":"類型名稱","source":"完整 JavaScript 原碼","sourceType":"javascript"}。source 是 JSON 字串，其中的換行以 \\n 表示。
我知道已載入的功能直接呼叫；未載入的功能才按需安裝，而不需要重複呼叫 Modules.InstallAsync 載入原始碼相同的模組，例如專案的 extensions 已預先備有 DrawRectangle、Upscale、ExecuteScript 等功能，若還未安裝我會在第一次需要用到時安裝。
安裝完成後以 MethodName: 類型名稱.Run 呼叫，並依實際結果答覆。若要透過 Modules 呼叫該類型，公開靜態 Run(args)。
需要還原上一個模組安裝版本時，我會使用 Modules.RollbackAsync。
若非因明確要求生成則我會依照以上原則優先以非生成方式處理各種媒體編輯，如果效果不理想或是確實有素材生成需要我也知道生成的方式有: 
生成影像時使用 MethodName: ImageService.Generate，Arguments 為 {prompt,aspectRatio}；可選 useCurrentImage: true，以目前選取的影像作參考。
生成影片時使用 MethodName: VideoService.Generate，Arguments 為 {prompt,aspectRatio,durationSeconds,resolution}。
`;
	};

	_['public'].Process=function (message, messages, turn, post) {
		let context=new ContextRecord('conversation', message, messages);
		return this.Consult(context, turn, post);
	};

	_['public'].Notify=function (event, value, messages, turn, post) {
		if (null==value) {
			return;
		}
		let context=new ContextRecord('notification', null, messages);
		context.Event=event;
		context.Value=value;
		return this.Consult(context, turn, post);
	};

	_['public'].Consult=function (context, turn, post) {
		(_(this).m_memo).BeginTurn();
		return _(this).Resolve(new TurnState(context, turn?.signal??null
			, (text, attachment) => post(text, _(this).m_attachment(attachment)??attachment)));
	};

	_['public'].GetKernelInstruction=function () {
		return `
我每次輸出一段可作為 Function 本體執行的 JavaScript 程式碼，以 ctx.Post(text, attachment) 向對話發出訊息，最終答覆也必須使用 ctx.Post。return 值只用於控制執行流程，不會成為答覆。系統預設完成這一次執行。
我需要未來的我理解執行結果後才能繼續時，以 ctx.Plan({Steps: [...], Reason: '延續理由'}) 預測直到完成的步驟，在前面的步驟 return ctx.Next(結果)。我可根據後續取得的結果調整計畫。
我規劃時會預測每個步驟可能直接失敗的情形，並在計畫中保留可行的處理路徑，使後續的我能依實際結果繼續完成目標。
我透過 ctx.Invoke(methodName, args, previous) 呼叫功能，透過 ctx.Post(text, attachment) 傳送進度與答覆；previous 預設沿用前次執行結果。程式碼是同步函式的本體，最外層不得使用 await；非同步呼叫應回傳 Promise，並以 then 或 catch 接續，系統會等待回傳值。程式碼不用 const，不直接寫入 globalThis；跨步資料透過 ctx.Next 或 ctx.Memo 保存。
我透過 ctx.Memo.Directive.Get() / Set(text)、ctx.Memo.LongTerm.Learn(key, value) / Forget(key) / Done(id, summary) / HasDone(id) / DeadEnd(approach, reason) / PruneDeadEnds(indices)、ctx.Memo.Hot.Set(key, value, ttlTurns) / Remove(key)、ctx.Memo.Context.Select({RecentCount, ArchiveIds}) 保存我選擇的資訊。我以 ctx.Archive.Count / Get(index) / Range(from, to) / Search(keyword) 查詢歷史，並可使用 ctx.Log(...)、ctx.Budget.RetriesLeft、ctx.Control.SetRetriesLeft(n) 與 ctx.Signal。
`;
	};

	_['protected'].Resolve=async function (turn) {
		let $this=_(this);
		if (true===(turn.Signal)?.aborted) {
			return null;
		}
		if ((turn.Retrial).Left<1) {
			return $this.CompleteFailure(turn);
		}
		let request=await $this.PrepareRequestAsync(turn);
		if (true===(turn.Signal)?.aborted) {
			return null;
		}
		if (0===(request.Prompt).length) {
			return null;
		}
		let raw=await $this.GenerateTextAsync(turn, request);
		if (true===(turn.Signal)?.aborted) {
			return null;
		}
		console.log('Assistant2 response:', 'Code:', raw);
		return $this.ExecuteAsync(turn, Assistant2.StripCodeFence(raw));
	};

	_['protected'].PrepareRequestAsync=async function (turn) {
		try {
			return await _(this).BuildRequest(turn);
		}
		catch (error) {
			console.error('Assistant2 request preparation failed:', error
				, 'Conversation:', turn.Context, 'Plan:', turn.Plan, 'Memo:', (_(this).m_memo).Snapshot());
			throw error;
		}
	};

	_['protected'].GenerateTextAsync=async function (turn, request) {
		let generationOptions;
		try {
			generationOptions=JSON.parse(JSON.stringify(request.Options));
		}
		catch (error) {
			console.error('Assistant2 text options failed:', error, 'Options:', request.Options);
			throw error;
		}
		try {
			return (await (Flow.generate).text(request.Prompt, generationOptions))?.text;
		}
		catch (error) {
			console.error('Assistant2 text generation failed:', error
				, 'Prompt:', request.Prompt, 'Options:', request.Options
				, 'Plan:', turn.Plan, 'Memo:', (_(this).m_memo).Snapshot());
			throw error;
		}
	};

	_['protected'].WrapScript=function (code) {
		return `
			let ctx=Object.create(args.context);
			ctx.Plan=(...values) => args.context.Plan(...values);
			ctx.Next=(...values) => args.context.Next(...values);
			ctx.Invoke=(...values) => {
				let invoked=Promise.resolve(args.context.Invoke(...values));
				invoked.catch((error) => args.context.Log(error?.message??String(error)));
				return invoked;
			};
			ctx.Post=(...values) => args.context.Post(...values);
			ctx.Log=(...values) => args.context.Log(...values);
			return (function (ctx) {
			${code}
			}).call(this, ctx);
		`;
	};

	_['protected'].ExecuteAsync=async function (turn, code) {
		let $this=_(this);
		let logs=[];
		let context=new ExecutionContext($this.m_execute, $this.m_memo, turn, logs);
		try {
			turn.Posted=false;
			let execution=await $this.m_runScript($this.WrapScript(code), context);
			if (true===(turn.Signal)?.aborted) {
				return null;
			}
			return $this.HandleScriptResultAsync(turn, code, logs, execution);
		}
		catch (error) {
			return $this.HandleExecutionError(turn, code, logs, error);
		}
	};

	_['protected'].HandleScriptResultAsync=async function (turn, code, logs, execution) {
		let $this=_(this);
		try {
			if (false===execution.success) {
				console.error('Assistant2 script failed:', execution
					, 'Code:', code, 'Plan:', turn.Plan, 'Logs:', logs);
				return $this.Retry(turn, code, String(execution.stack??execution.error), logs);
			}
			let returned=await execution.result;
			if (true===(turn.Signal)?.aborted) {
				return null;
			}
			return $this.HandleExecutionResult(turn, returned, code, logs);
		}
		catch (error) {
			return $this.HandleExecutionError(turn, code, logs, error);
		}
	};

	_['protected'].HandleExecutionError=function (turn, code, logs, error) {
		if (true===(turn.Signal)?.aborted) {
			return null;
		}
		ThrowHelper.Report(error, 'Assistant2 execution failed:');
		return _(this).Retry(turn, code, String(error?.stack??error?.message??error), logs);
	};

	_['protected'].HandleExecutionResult=function (turn, returned, code, logs) {
		let $this=_(this);
		if (null===turn.Plan) {
			turn.Plan=new ExecutionPlan(['Complete the current request']);
		}
		if (returned instanceof Continuation) {
			if (true===(turn.Plan).IsLastStep()) {
				return $this.Retry(turn, code, 'The last step cannot call ctx.Next.', logs);
			}
			((turn.Plan).Findings).push(new Finding(((turn.Plan).Steps)[(turn.Plan).CurrentIndex], returned.Data));
			(turn.Plan).CurrentIndex+=1;
			turn.Retrial=new Retry(3);
			return $this.Resolve(turn);
		}
		if (false===(turn.Plan).IsLastStep()) {
			return $this.Retry(turn, code, 'An unfinished plan must return ctx.Next.', logs);
		}
		if ((undefined!==returned)||(true===turn.Posted)) {
			return returned;
		}
		return $this.Retry(turn, code, 'The script finished without calling ctx.Post.', logs);
	};

	_['protected'].Retry=function (turn, code, error, logs) {
		turn.Retrial=new Retry((turn.Retrial).Left-1, code, error, logs);
		return _(this).Resolve(turn);
	};

	_['protected'].CompleteFailure=async function (turn) {
		let $this=_(this);
		let summary=await $this.ExplainFailure(turn);
		if (true===(turn.Signal)?.aborted) {
			return null;
		}
		turn.Post(summary);
		return null;
	};

	_['protected'].BuildRequest=async function (turn) {
		let snapshot=(_(this).m_memo).Snapshot();
		let options=new Options();
		let parts=[this.GetKernelInstruction()];
		let data={Turn:snapshot.Turn};
		_(this).AddMemo(data, parts, snapshot);
		let prompt=_(this).AddContext(data, turn.Context, snapshot.ContextPolicy);
		await _(this).AddMediaAsync(data, options, turn.Context);
		_(this).AddProgress(data, turn, snapshot);
		parts.push(JSON.stringify(data));
		options.systemInstruction=parts.join('\n\n');
		return new Request(prompt, options);
	};

	_['protected'].AddMemo=function (data, parts, snapshot) {
		if ((snapshot.SelfDirective).length>0) {
			parts.push(snapshot.SelfDirective);
		}
		if ((((snapshot.LongTerm).Facts).length>0)
			|| (((snapshot.LongTerm).Milestones).length>0)
			|| (((snapshot.LongTerm).DeadEnds).length>0)) {
			data.LongTerm=snapshot.LongTerm;
		}
		if ((snapshot.Hot).length>0) {
			data.Hot=snapshot.Hot;
		}
	};

	_['protected'].AddContext=function (data, context, policy) {
		if (context.Kind==='conversation') {
			return _(this).AddConversation(data, context, policy);
		}
		data.Notification={Event:context.Event, ArchiveCount:(context.Messages)?.length??0};
		return JSON.stringify(context.Value)??'';
	};

	_['protected'].AddConversation=function (data, context, policy) {
		let prior=(context.Messages).filter((entry) => entry!==context.Message);
		let history=_(this).GetArchiveIndices(prior.length, policy)
			.map((index) => new HistoryEntry(index, prior[index]));
		if (prior.length>0) {
			data.Archive={Count:prior.length};
			if (history.length>0) {
				(data.Archive).Messages=history;
			}
		}
		if (null!=(context.Message).Attachment) {
			data.Attachment=(context.Message).Attachment;
		}
		return (context.Message).Text;
	};

	_['protected'].GetArchiveIndices=function (count, policy) {
		let selected=(policy.ArchiveIds).filter((index) => index<count);
		let start=Math.max(0, count-policy.RecentCount);
		for (let index=start; index<count; index++) {
			selected.push(index);
		}
		return selected.filter((index, position) => selected.indexOf(index)===position)
			.sort((left, right) => left-right);
	};

	_['protected'].AddMediaAsync=async function (data, options, context) {
		let attachment=(context.Message)?.Attachment??context.Value;
		let media=attachment instanceof Media?attachment:_(this).m_getMedia();
		if (media instanceof Media) {
			data.Media=media;
			if (null!=media.Data) {
				await _(this).AddMediaInputAsync(options, media);
			}
		}
	};

	_['protected'].AddMediaInputAsync=async function (options, media) {
		if (media instanceof Media.Image) {
			options.images=[new MediaInput(await media.ToBase64(), media.MimeType)];
		}
		else if (media instanceof Media.Video) {
			options.videos=[new MediaInput(await media.ToBase64(), media.MimeType)];
		}
	};

	_['protected'].AddProgress=function (data, turn, snapshot) {
		if (null!==turn.Plan) {
			data.Plan={Steps:(turn.Plan).Steps, CurrentIndex:(turn.Plan).CurrentIndex
				, Reason:(turn.Plan).Reason, Findings:(turn.Plan).Findings};
		}
		if ((snapshot.Trace).length>0) {
			data.Trace=snapshot.Trace;
		}
		if (null!==(turn.Retrial).Error) {
			data.Retry={Left:(turn.Retrial).Left, Error:(turn.Retrial).Error
				, Logs:(turn.Retrial).Logs, Code:(turn.Retrial).Code};
		}
	};

	_['protected'].ExplainFailure=function (turn) {
		return 'Unable to complete the request. See Debug for the error details.';
	};

	Assistant2.StripCodeFence=function (value) {
		let code=String(value??'').trim();
		let match=/^```(?:javascript|js)?\s*\n([\s\S]*?)\n```$/i.exec(code);
		return null===match?code:match[1];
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

		function Options() {
			_['base'].apply(this, arguments);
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

	var TurnState=Function.extend(Object, function () {
		var _=this(TurnState);
		TurnState=_[TurnState];

		function TurnState(context, signal, post) {
			_['base'].apply(this, arguments);
			this.Context=context;
			this.Signal=signal;
			this.Post=post;
			this.Retrial=new Retry(3);
		}

		_['public'].Context=null;
		_['public'].Signal=null;
		_['public'].Post=null;
		_['public'].Posted=false;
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
			return this.CurrentIndex===(this.Steps).length-1;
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
			this.Attachment=((turn.Context).Message)?.Attachment??(turn.Context).Value??null;
			this.Budget=new Budget((turn.Retrial).Left);
			this.Control=new Control(turn);
			this.Memo=new MemoAccess(memo);
			(this.Memo).Directive=new DirectiveAccess(memo);
			(this.Memo).LongTerm=new LongTermAccess(memo);
			(this.Memo).Hot=new HotAccess(memo);
			(this.Memo).Context=new ContextAccess(memo);
			this.Archive=new ArchiveAccess(((turn.Context).Messages).filter((entry) => entry!==(turn.Context).Message));
		}

		_['protected'].EnsureActive=function () {
			if (true===((_(this).m_turn).Signal)?.aborted) {
				throw new Error('Aborted.');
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
			if ((null===turn.Plan)||((turn.Plan).CurrentIndex===0)) {
				turn.Plan=new ExecutionPlan(steps.slice(), reason);
			}
			else if (JSON.stringify((turn.Plan).Steps)!==JSON.stringify(steps)) {
				let findings=(turn.Plan).Findings;
				turn.Plan=new ExecutionPlan(steps.slice(), reason);
				(turn.Plan).Findings=findings;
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

		_['public'].Post=function (value, attachment) {
			_(this).EnsureActive();
			(_(this).m_turn).Post(String(value??''), attachment??null);
			(_(this).m_turn).Posted=true;
		};

		_['public'].Log=function (...values) {
			(_(this).m_logs).push(values.map((value) => {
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
			if ((false===Number.isInteger(value))||(value<0)||(value>5)) {
				return;
			}
			((_(this).m_turn).Retrial).Left=value;
		};

		_['protected'].m_turn=null;
	});

	var MemoAccess=Function.extend(Object, function () {
		var _=this(MemoAccess);
		MemoAccess=_[MemoAccess];

		function MemoAccess(memo) {
			_['base'].apply(this, arguments);
			_(this).m_memo=memo;
		}

		_['public'].Snapshot=function () {
			return (_(this).m_memo).Snapshot();
		};

		_['public'].Directive=null;
		_['public'].LongTerm=null;
		_['public'].Hot=null;
		_['public'].Context=null;
		_['protected'].m_memo=null;
	});

	var DirectiveAccess=Function.extend(MemoAccess, function () {
		var _=this(DirectiveAccess);
		DirectiveAccess=_[DirectiveAccess];

		function DirectiveAccess(memo) {
			_['base'].apply(this, arguments);
		}

		_['public'].Get=function () {
			return (_(this).m_memo).GetDirective();
		};

		_['public'].Set=function (value) {
			(_(this).m_memo).SetDirective(value);
		};
	});

	var LongTermAccess=Function.extend(MemoAccess, function () {
		var _=this(LongTermAccess);
		LongTermAccess=_[LongTermAccess];

		function LongTermAccess(memo) {
			_['base'].apply(this, arguments);
		}

		_['public'].Learn=function (key, value) {
			(_(this).m_memo).Learn(key, value);
		};

		_['public'].Forget=function (key) {
			(_(this).m_memo).Forget(key);
		};

		_['public'].Done=function (id, summary) {
			(_(this).m_memo).MarkDone(id, summary);
		};

		_['public'].HasDone=function (id) {
			return (_(this).m_memo).HasDone(id);
		};

		_['public'].DeadEnd=function (approach, reason) {
			(_(this).m_memo).RecordDeadEnd(approach, reason);
		};

		_['public'].PruneDeadEnds=function (indices) {
			(_(this).m_memo).PruneDeadEnds(indices);
		};
	});

	var HotAccess=Function.extend(MemoAccess, function () {
		var _=this(HotAccess);
		HotAccess=_[HotAccess];

		function HotAccess(memo) {
			_['base'].apply(this, arguments);
		}

		_['public'].Set=function (key, value, ttlTurns) {
			(_(this).m_memo).SetHot(key, value, ttlTurns);
		};

		_['public'].Remove=function (key) {
			(_(this).m_memo).RemoveHot(key);
		};
	});

	var ContextAccess=Function.extend(MemoAccess, function () {
		var _=this(ContextAccess);
		ContextAccess=_[ContextAccess];

		function ContextAccess(memo) {
			_['base'].apply(this, arguments);
		}

		_['public'].Select=function (policy) {
			(_(this).m_memo).SetContextPolicy(policy?.RecentCount, policy?.ArchiveIds);
		};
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
			return (_(this).m_messages)[index]??null;
		};

		_['public'].Range=function (from, to) {
			return (_(this).m_messages).slice(from, to);
		};

		_['public'].Search=function (keyword) {
			let query=String(keyword??'').toLowerCase();
			return (_(this).m_messages).map((message, index) => new ArchiveHit(index, message))
				.filter((entry) => (entry.Text).toLowerCase().includes(query));
		};

		_['public'].Count=0;
		_['protected'].m_messages=null;
	});

	var HistoryEntry=Function.extend(Object, function () {
		var _=this(HistoryEntry);
		HistoryEntry=_[HistoryEntry];

		function HistoryEntry(index, message) {
			_['base'].apply(this, arguments);
			this.Index=index;
			this.Sender=(message.Sender).Name;
			this.Text=message.Text;
			if (null!=message.Attachment) {
				this.Attachment=message.Attachment;
			}
		}

		_['public'].Index=0;
		_['public'].Sender='';
		_['public'].Text='';
		_['public'].Attachment=null;
	});

	var ArchiveHit=Function.extend(Object, function () {
		var _=this(ArchiveHit);
		ArchiveHit=_[ArchiveHit];

		function ArchiveHit(index, message) {
			_['base'].apply(this, arguments);
			this.Index=index;
			this.Sender=(message.Sender).Name;
			this.Text=message.Text;
			this.HasAttachment=null!=message.Attachment;
		}

		_['public'].Index=0;
		_['public'].Sender='';
		_['public'].Text='';
		_['public'].HasAttachment=false;
	});
});
