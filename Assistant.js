var Assistant=Function.extend(Participant, function () {
	var _=this(Assistant);
	Assistant=_[Assistant];

	function Assistant(execute, requestOptions, attachment) {
		_['base'].call(this, 'assistant');
		let $this=_(this);
		$this.m_execute=execute;
		$this.m_requestOptions=requestOptions;
		$this.m_attachment=attachment;
	}

	_['public'].Process=function (message, messages, turn, reply) {
		return this.Consult({Kind:'conversation', Message:message, Messages:messages}, turn, reply
			, (response, result) => reply(response, _(this).m_attachment(result)));
	};

	_['public'].Start=function (language, turn, reply, complete) {
		return this.Consult({Kind:'startup', Language:language}, turn, reply, complete);
	};

	_['public'].Notify=function (event, value, messages, turn, reply, complete) {
		return this.Consult({Kind:'notification', Messages:messages, Event:event, Value:value}, turn, reply, complete);
	};

	Assistant.RequestResponse=async function (prompt, options, signal) {
		let request=prompt;
		for (let attempt=0; attempt<3; attempt++) {
			if (true===signal?.aborted) {
				return null;
			}
			let raw=(await Flow.generate.text(request, options))?.text;
			console.log('Assistant response:', raw);
			if (true===signal?.aborted) {
				return null;
			}
			let response;
			let error=null;
			try {
				response=JSON.parse(raw);
			}
			catch (parseError) {
				error=parseError;
			}
			if (null===error) {
				return response;
			}
			console.warn('Invalid assistant JSON:', error);
			request=`${prompt}
上一個回應無法由 JSON.parse 解析：${JSON.stringify(raw)}
請重新回答，只回傳 JSON 物件，不要以文字或 Markdown 包裹。
`;
		}
		if (true===signal?.aborted) {
			return null;
		}
		ThrowHelper.Throw('Assistant returned no valid JSON after three attempts.');
	};

	_['public'].Consult=async function (data, turn, reply, complete) {
		let $this=_(this);
		let completed=[];
		let lastResult=null;
		for (; true!==turn?.signal.aborted; ) {
			let request=await $this.GetRequest(data, completed);
			let response=await Assistant.RequestResponse(request.Prompt, request.Options, turn?.signal);
			if (true===turn?.signal.aborted) {
				return null;
			}
			if (0===(response?.MethodName?.length??0)) {
				complete?.(response, lastResult);
				return;
			}
			if (0<(response?.Reply?.length??0)) {
				reply(response);
			}
			if (true===turn?.signal.aborted) {
				return null;
			}
			try {
				lastResult=await $this.m_execute(response.MethodName, response.Arguments, lastResult);
				completed.push({MethodName:response.MethodName, Result:$this.GetResultText(lastResult), Failed:false});
			}
			catch (error) {
				ThrowHelper.Report(error, 'Method failed:');
				lastResult=null;
				completed.push({MethodName:response.MethodName, Result:error?.message??String(error), Failed:true});
			}
		}
		return null;
	};

	_['protected'].GetResultText=function (value) {
		return JSON.stringify(value)??String(value);
	};

	_['public'].GetInstruction=function () {
		return `
編寫新模組時，請先閱讀 https://esm.sh/gh/kenkin360/Function.extend/README.md?raw
依 Function.extend 宣告、公開方法與靜態 Run 的方式編寫完整 JavaScript。
可用 Resource.List 列出可取得原碼的名稱，再以 Resource.Read，Arguments 為名稱，查閱原碼。
未載入的外部原碼可以 SourceHelper.Read 讀取，Arguments 為原碼 URL；讀取原碼不需要 Modules.Install。
使用 Modules.Install，Arguments 為 {"name":"類型名稱","source":"完整 JavaScript 原碼","sourceType":"javascript"}。
可按需安裝 ExecuteScript：Modules.Install 的 Arguments 為 {"name":"ExecuteScript","source":"https://esm.sh/gh/kenkin360/FlowAssistant/extensions/ExecuteScript.js?raw","sourceType":"url"}。安裝後以 ExecuteScript.Run 同步執行 JavaScript；以 this 存取應用程式環境，欲回傳結果須明確 return。程式碼啟動的非同步工作若產生未處理錯誤，會顯示在 Diagnostics。

頂層 var 名稱須與 name 相同，並公開靜態 Run(args)。source 是 JSON 字串，其中的換行以 \\n 表示。
安裝完成後呼叫 類型名稱.Run，並依執行結果答覆。
撤銷安裝：Modules.Rollback。
清空對話：Conversation.Clear。

影像生成使用 MethodName: ImageService.Generate，Arguments 為 {prompt,aspectRatio}；可選 useCurrentImage: true 以目前選取的影像作參考。
產生影片時使用 MethodName: VideoService.Generate，Arguments 為 {prompt,aspectRatio,durationSeconds,resolution}。

我將以 ${JSON.stringify(new Assistant.Response({Reply:'回覆內容'}))} 格式回應出能直接被 JSON.parse() 正確解析的字串來進行答覆或是執行方法。
`;
	};

	_['protected'].GetConversationRequest=async function (data) {
		let prior=data.Messages.filter((entry) => entry!==data.Message);
		let history=prior.map((entry) => {
			let attachment=null!=entry.Attachment?`
附件：${JSON.stringify(entry.Attachment)}
`:'';
			return `${entry.Sender}: ${entry.Text}${attachment}`;
		}).join('\n\n');
		let attachment=null!=data.Message.Attachment?`
本輪附件：${JSON.stringify(data.Message.Attachment)}
`:'';
		let prompt=`
先前對話：
${history}
本輪要求：
${data.Message.Text}
${attachment}
`;
		let options={systemInstruction:this.GetInstruction()};
		Object.assign(options, await _(this).m_requestOptions(data.Message.Attachment));
		return new Assistant.Request(prompt, options);
	};

	_['protected'].GetStartupRequest=function (data) {
		return new Assistant.Request(`
請以 ${data.Language??'en'} 問候使用者並詢問需求。
`
			, {systemInstruction:this.GetInstruction()});
	};

	_['protected'].GetNotificationRequest=function (data) {
		let recent=data.Messages.map((entry) => `${entry.Sender}: ${entry.Text}`).join('\n');
		return new Assistant.Request(`
最近對話：
${recent}
事件：${data.Event}
實際結果：${JSON.stringify(data.Value)}
請依目前對話語言，根據實際結果回答。
`
			, {systemInstruction:this.GetInstruction()});
	};

	_['protected'].GetContinuation=function (request, completed) {
		if (0===completed.length) {
			return request;
		}
		return new Assistant.Request(`
${request.Prompt}
已完成的方法與實際結果：
${completed.map((entry) => `
${entry.MethodName} ${entry.Failed?'執行失敗':'的實際回傳'}：
${entry.Result}
`).join('\n')}
請依這些結果決定是否需要下一個方法，或根據結果回答。
`
			, request.Options);
	};

	_['protected'].GetRequest=async function (data, completed) {
		let requests=Object.assign(Object.create(null), {
			conversation:() => _(this).GetConversationRequest(data)
			, startup:() => _(this).GetStartupRequest(data)
			, notification:() => _(this).GetNotificationRequest(data)
		});
		return _(this).GetContinuation(await requests[data.Kind](), completed);
	};

	_['protected'].m_execute=null;
	_['protected'].m_requestOptions=null;
	_['protected'].m_attachment=null;

	var Request=Function.extend(Object, function () {
		var _=this(Request);
		Request=_[Request];

		function Request(prompt, options) {
			_['base'].apply(this, arguments);
			this.Prompt=prompt??'';
			this.Options=options??null;
		}

		_['public'].Prompt='';
		_['public'].Options=null;
	});

	var Response=Function.extend(Object, function () {
		var _=this(Response);
		Response=_[Response];

		function Response(value) {
			_['base'].apply(this, arguments);
			this.Reply=value?.Reply??'';
			this.MethodName=value?.MethodName??null;
			this.Arguments=value?.Arguments??null;
		}

		_['public'].Reply='';
		_['public'].MethodName=null;
		_['public'].Arguments=null;

		_['public'].toJSON=function () {
			return {Reply:this.Reply, MethodName:this.MethodName, Arguments:this.Arguments};
		};
	});

	Assistant.Request=Request;
	Assistant.Response=Response;
});
