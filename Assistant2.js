var Assistant2=Function.extend(Participant, function () {
	var _=this(Assistant2);
	Assistant2=_[Assistant2];

	function Assistant2(execute, getMedia, bootstrapDirective, runScript) {
		_['base'].call(this, 'assistant');
		let $this=_(this);
		$this.m_execute=execute;
		$this.m_getMedia=getMedia;
		$this.m_runScript=runScript;
		$this.m_memo=new CognitiveMemo(bootstrapDirective??Assistant2.DefaultBootstrapDirective());
		$this.m_pending=Promise.resolve();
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
若非因明確要求生成則我會依照以上原則優先以非生成方式處理各種媒體編輯。
`;
	};

	_['public'].Process=function (inputs, messages, turn, post) {
		let context=new ContextRecord('conversation', inputs, messages);
		return this.Consult(context, turn, post);
	};

	_['public'].Notify=function (event, value, messages, turn, post) {
		if (null==value) {
			return;
		}
		let context=new ContextRecord('notification', [], messages);
		context.Event=event;
		context.Value=value;
		return this.Consult(context, turn, post);
	};

	_['public'].Consult=function (context, turn, post) {
		let $this=_(this);
		let work=$this.m_pending.then(() => {
			if (true===turn?.signal?.aborted) {
				return null;
			}
			$this.m_memo.BeginTurn();
			return $this.Resolve(new TurnState(context, turn?.signal??null, post));
		});
		$this.m_pending=work.then(() => null, () => null);
		return work;
	};

	_['public'].GetKernelInstruction=function () {
		return `
我每次輸出一段非同步函式本體的 JavaScript 程式碼，以 ctx.Post(content) 向對話發出一個內容；文字與媒體須分別呼叫，最終答覆也必須使用 ctx.Post。程式碼不以頂層 return 控制流程，系統會等待本體執行完畢。
我需要未來的我理解執行結果後才能繼續時，以 ctx.Plan({Steps: [...], Reason: '延續理由'}) 預測直到完成的步驟。每步正常完成後系統自動推進；可呼叫 ctx.Next(結果) 記錄本步結果，後續可用 ctx.Plan() 讀取計畫並根據結果調整。
我透過 ctx.Invoke(methodName, args, previous) 呼叫功能，透過 ctx.Post(content) 傳送進度與答覆；previous 預設沿用前次執行結果。本輪輸入可由 ctx.Inputs 取得原始訊息與 Content 物件，通知值則由 ctx.Value 取得。非同步工作需要等待時使用 await；沒有等待的工作不屬於本輪結果。程式碼不用 const，不直接寫入 globalThis；跨步資料透過 ctx.Next 或 ctx.Memo 保存。
我可用 ctx.Memo.Snapshot() 按需讀取長期記憶、Hot 與 Trace，用 ctx.Plan() 讀取計畫，用 ctx.Budget.Error / Code / Logs 查閱上次失敗。我透過 ctx.Memo.Directive.Get() / Set(text)、ctx.Memo.LongTerm.Learn(key, value) / Forget(key) / Done(id, summary) / HasDone(id) / DeadEnd(approach, reason) / PruneDeadEnds(indices)、ctx.Memo.Hot.Set(key, value, ttlTurns) / Remove(key) 保存資訊。我以 ctx.Archive.Count / Get(index) / Range(from, to) / Search(keyword) 查詢歷史，也可使用 ctx.Log(...)、ctx.Budget.RetriesLeft 與 ctx.Signal。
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
		let raw;
		try {
			raw=await $this.RequestCodeAsync(turn);
		}
		catch (error) {
			return $this.Retry(turn, null, String(error?.message??error), []);
		}
		if ((true===(turn.Signal)?.aborted)||(null===raw)) {
			return null;
		}
		console.log('Assistant2 response:', 'Code:', raw);
		return $this.ExecuteAsync(turn, raw);
	};

	_['protected'].RequestCodeAsync=async function (turn) {
		let options=new Options();
		let prompt;
		let phase='request preparation';
		try {
			options.systemInstruction=[this.GetKernelInstruction(), (_(this).m_memo).GetDirective()]
				.filter((value) => 0<value.length).join('\n\n');
			prompt=_(this).GetPrompt(turn.Context);
			await _(this).AddMediaAsync(options, turn.Context, turn);
			if (true===(turn.Signal)?.aborted) {
				return null;
			}
			phase='text generation';
			return (await (Flow.generate).text(prompt, options))?.text;
		}
		catch (error) {
			console.error(`Assistant2 ${phase} failed:`, error
				, 'Prompt:', prompt, 'Options:', options, 'Conversation:', turn.Context
				, 'Plan:', turn.Plan, 'Memo:', (_(this).m_memo).Snapshot());
			throw error;
		}
	};

	_['protected'].GetPrompt=function (context) {
		if ('notification'===context.Kind) {
			return `通知：${context.Event??'事件'}。請從 ctx.Value 取得內容。`;
		}
		let prompt=(context.Inputs).filter((entry) => String===(entry.Content)?.constructor)
			.map((entry) => entry.Content).join('\n');
		return 0<prompt.length?prompt:'請處理目前的內容。';
	};

	_['protected'].WrapScript=function (code) {
		return `
			let ctx=Object.create(args.context);
			ctx.Plan=(...values) => args.context.Plan(...values);
			ctx.Next=(...values) => args.context.Next(...values);
			ctx.Invoke=(...values) => args.context.Invoke(...values);
			ctx.Post=(...values) => args.context.Post(...values);
			ctx.Log=(...values) => args.context.Log(...values);
			return (async function (ctx) {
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
			turn.NextData=null;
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
				return $this.Retry(turn, code, $this.FormatError(execution.error, execution.stack), logs);
			}
			await execution.result;
			if (true===(turn.Signal)?.aborted) {
				return null;
			}
			return $this.HandleExecutionResult(turn, code, logs);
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
		return _(this).Retry(turn, code, _(this).FormatError(error), logs);
	};

	_['protected'].FormatError=function (error, stack) {
		let message=error?.message??String(error??'Unknown error');
		let trace=stack??error?.stack;
		return null==trace?message:`${message}\n${trace}`;
	};

	_['protected'].HandleExecutionResult=function (turn, code, logs) {
		let $this=_(this);
		if (null===turn.Plan) {
			turn.Plan=new ExecutionPlan(['Complete the current request']);
		}
		if ((turn.Plan).CurrentIndex<((turn.Plan).Steps).length-1) {
			((turn.Plan).Findings).push(new Finding(((turn.Plan).Steps)[(turn.Plan).CurrentIndex], turn.NextData));
			(turn.Plan).CurrentIndex+=1;
			turn.Retrial=new Retry(3);
			return $this.Resolve(turn);
		}
		if (true===turn.Posted) {
			return null;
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

	_['protected'].AddMediaAsync=async function (options, context, turn) {
		let media=(context.Inputs).map((entry) => entry.Content).filter((content) => content instanceof Media);
		if (0===media.length) {
			let current=context.Value instanceof Media?context.Value:_(this).m_getMedia();
			if (current instanceof Media) {
				media.push(current);
			}
		}
		for (let item of media) {
			if (null!=item.Data) {
				await _(this).AddMediaInputAsync(options, item, turn);
			}
		}
	};

	_['protected'].AddMediaInputAsync=async function (options, media, turn) {
		if (false===((media instanceof Media.Image)||(media instanceof Media.Video))) {
			return;
		}
		let index=(turn.Media).indexOf(media);
		if (index<0) {
			let input=new MediaInput(await media.ToBase64(), media.MimeType);
			index=(turn.Media).push(media)-1;
			(turn.MediaInput).push(input);
		}
		if (media instanceof Media.Image) {
			(options.images??=[]).push((turn.MediaInput)[index]);
		}
		else if (media instanceof Media.Video) {
			(options.videos??=[]).push((turn.MediaInput)[index]);
		}
	};

	_['protected'].ExplainFailure=function (turn) {
		let locale=navigator.language??'en';
		return DisplayText.GetText(/^en(?:-|$)/i.test(locale)?'en':locale, 'failure');
	};

	_['protected'].m_execute=null;
	_['protected'].m_getMedia=null;
	_['protected'].m_runScript=null;
	_['protected'].m_memo=null;
	_['protected'].m_pending=null;

	var ContextRecord=Function.extend(Object, function () {
		var _=this(ContextRecord);
		ContextRecord=_[ContextRecord];

	function ContextRecord(kind, inputs, messages) {
			_['base'].apply(this, arguments);
			this.Kind=kind;
		this.Inputs=inputs??[];
			this.Messages=messages??[];
		}

		_['public'].Kind='';
	_['public'].Inputs=null;
	_['public'].Messages=null;
		_['public'].Event=null;
		_['public'].Value=null;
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
			this.Media=[];
			this.MediaInput=[];
		}

		_['public'].Context=null;
		_['public'].Signal=null;
		_['public'].Post=null;
		_['public'].Posted=false;
		_['public'].Plan=null;
		_['public'].NextData=null;
		_['public'].Retrial=null;
		_['public'].Media=null;
		_['public'].MediaInput=null;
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
			this.Inputs=(turn.Context).Inputs;
			this.Value=(turn.Context).Value;
			this.Budget=new Budget(turn.Retrial);
			this.Memo=new MemoAccess(memo);
			(this.Memo).Directive=new DirectiveAccess(memo);
			(this.Memo).LongTerm=new LongTermAccess(memo);
			(this.Memo).Hot=new HotAccess(memo);
			this.Archive=new ArchiveAccess(((turn.Context).Messages).filter((entry) => false===((turn.Context).Inputs).includes(entry)));
		}

		_['protected'].EnsureActive=function () {
			if (true===((_(this).m_turn).Signal)?.aborted) {
				throw new Error('Aborted.');
			}
		};

		_['public'].Plan=function (definition) {
			_(this).EnsureActive();
			let turn=_(this).m_turn;
			if (undefined===definition) {
				return turn.Plan;
			}
			let steps=definition?.Steps;
			let reason=definition?.Reason;
			if ((false===Array.isArray(steps))||(steps.length<1)) {
				throw new Error('A plan must contain at least one step.');
			}
			if (steps.length>1) {
				if (0===String(reason??'').trim().length) {
					throw new Error('A multistep plan needs a reason.');
				}
			}
			if ((null===turn.Plan)||((turn.Plan).CurrentIndex===0)) {
				turn.Plan=new ExecutionPlan(steps.slice(), reason);
			}
			else {
				_(this).RevisePlan(turn.Plan, steps, reason);
			}
		};

		_['protected'].RevisePlan=function (plan, steps, reason) {
			if ((steps.length<plan.CurrentIndex+1)
				|| (false===steps.slice(0, plan.CurrentIndex).every((step, index) => step===(plan.Steps)[index]))) {
				throw new Error('A revised plan must preserve completed steps.');
			}
			plan.Steps=steps.slice();
			plan.Reason=reason??'';
		};

		_['public'].Next=function (data) {
			_(this).EnsureActive();
			(_(this).m_turn).NextData=data??null;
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

		_['public'].Post=function (content) {
			_(this).EnsureActive();
			(_(this).m_turn).Post(content);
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
		_['public'].Inputs=null;
		_['public'].Value=null;
		_['public'].Budget=null;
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

		function Budget(retry) {
			_['base'].apply(this, arguments);
			this.RetriesLeft=retry.Left;
			this.Error=retry.Error;
			this.Code=retry.Code;
			this.Logs=retry.Logs;
		}

		_['public'].RetriesLeft=0;
		_['public'].Error=null;
		_['public'].Code=null;
		_['public'].Logs=null;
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
			return (_(this).m_messages).flatMap((message, index) => {
				if (String===(message.Content)?.constructor) {
					return (message.Content).toLowerCase().includes(query)?[new ArchiveHit(index, message)]:[];
				}
				return [];
			});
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
			this.Sender=(message.Sender).Name;
			this.Content=message.Content;
			this.Parent=(message.Parent)?.Id??null;
		}

		_['public'].Index=0;
		_['public'].Sender='';
		_['public'].Content=null;
		_['public'].Parent=null;
	});
});
