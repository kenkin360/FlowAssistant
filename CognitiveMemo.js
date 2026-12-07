var CognitiveMemo=Function.extend(Object, function () {
	var _=this(CognitiveMemo);
	CognitiveMemo=_[CognitiveMemo];

	function CognitiveMemo(initialDirective) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_selfDirective=initialDirective??'';
		$this.m_facts=new Map();
		$this.m_milestones=new Map();
		$this.m_deadEnds=[];
		$this.m_hot=new Map();
		$this.m_contextPolicy=new ContextPolicy(0, []);
		$this.m_turnIndex=0;
		$this.m_trace=[];
		$this.m_lastResult=null;
	}

	_['public'].GetDirective=function () {
		return _(this).m_selfDirective;
	};

	_['public'].SetDirective=function (value) {
		_(this).m_selfDirective=String(value??'').trim();
	};

	_['public'].Learn=function (key, conclusion) {
		if (0===String(key??'').trim().length) {
			return;
		}
		_(this).m_facts.set(String(key), conclusion);
	};

	_['public'].Forget=function (key) {
		_(this).m_facts.delete(String(key));
	};

	_['public'].MarkDone=function (id, summary) {
		if (0===String(id??'').trim().length) {
			return;
		}
		_(this).m_milestones.set(String(id), summary??true);
	};

	_['public'].HasDone=function (id) {
		return _(this).m_milestones.has(String(id));
	};

	_['public'].RecordDeadEnd=function (approach, reason) {
		let $this=_(this);
		$this.m_deadEnds.push(new DeadEnd(String(approach), String(reason), $this.m_turnIndex));
		if (24<$this.m_deadEnds.length) {
			$this.m_deadEnds.shift();
		}
	};

	_['public'].PruneDeadEnds=function (indices) {
		let keep=new Set(Array.isArray(indices)?indices:[]);
		_(this).m_deadEnds=_(this).m_deadEnds.filter((entry, index) => keep.has(index));
	};

	_['public'].SetHot=function (key, value, ttlTurns) {
		if (0===String(key??'').trim().length) {
			return;
		}
		let ttl=2;
		if (Number.isInteger(ttlTurns)) {
			if (ttlTurns>0) {
				ttl=ttlTurns;
			}
		}
		_(this).m_hot.set(String(key), new HotEntry(value, _(this).m_turnIndex+ttl));
	};

	_['public'].RemoveHot=function (key) {
		_(this).m_hot.delete(String(key));
	};

	_['public'].SetContextPolicy=function (recentCount, archiveIds) {
		let policy=_(this).m_contextPolicy;
		if (Number.isInteger(recentCount)) {
			if (recentCount>=0) {
				policy.RecentCount=Math.min(recentCount, 10);
			}
		}
		if (Array.isArray(archiveIds)) {
			policy.ArchiveIds=archiveIds.filter((id) => (Number.isInteger(id))?id>=0:false);
		}
	};

	_['public'].BeginTurn=function () {
		let $this=_(this);
		$this.m_turnIndex+=1;
		$this.m_trace=[];
		$this.m_lastResult=null;
		for (let [key, entry] of $this.m_hot) {
			if ($this.m_turnIndex>entry.ExpiresAtTurn) {
				$this.m_hot.delete(key);
			}
		}
	};

	_['public'].RecordInvocation=function (methodName, result, failed) {
		let value;
		let recorded=result;
		if (true===Array.isArray(result)) {
			recorded=result.map((entry) => entry instanceof (Resource.Module)?[entry.GetName(), entry.IsLoaded()]:entry);
		}
		try {
			value=JSON.stringify(recorded);
		}
		catch (error) {
			value=String(result);
		}
		let text=undefined===value?String(result):value;
		_(this).m_trace.push(new Invocation(methodName, text.slice(0, 6000), true===failed));
		_(this).m_lastResult=true===failed?null:result;
	};

	_['public'].GetLastResult=function () {
		return _(this).m_lastResult;
	};

	_['public'].Snapshot=function () {
		let $this=_(this);
		let hot=[];
		for (let [key, entry] of $this.m_hot) {
			hot.push(new HotSnapshot(key, entry.Value, entry.ExpiresAtTurn-$this.m_turnIndex));
		}
		return new Snapshot($this.m_turnIndex, $this.m_selfDirective
			, new LongTermSnapshot([...$this.m_facts], [...$this.m_milestones], $this.m_deadEnds.slice())
			, hot, new ContextPolicy($this.m_contextPolicy.RecentCount, $this.m_contextPolicy.ArchiveIds.slice())
			, $this.m_trace.slice());
	};

	_['protected'].m_selfDirective='';
	_['protected'].m_facts=null;
	_['protected'].m_milestones=null;
	_['protected'].m_deadEnds=null;
	_['protected'].m_hot=null;
	_['protected'].m_contextPolicy=null;
	_['protected'].m_turnIndex=0;
	_['protected'].m_trace=null;
	_['protected'].m_lastResult=null;

	var ContextPolicy=Function.extend(Object, function () {
		var _=this(ContextPolicy);
		ContextPolicy=_[ContextPolicy];

		function ContextPolicy(recentCount, archiveIds) {
			_['base'].apply(this, arguments);
			this.RecentCount=recentCount;
			this.ArchiveIds=archiveIds;
		}

		_['public'].RecentCount=0;
		_['public'].ArchiveIds=null;
	});

	var HotEntry=Function.extend(Object, function () {
		var _=this(HotEntry);
		HotEntry=_[HotEntry];

		function HotEntry(value, expiresAtTurn) {
			_['base'].apply(this, arguments);
			this.Value=value;
			this.ExpiresAtTurn=expiresAtTurn;
		}

		_['public'].Value=null;
		_['public'].ExpiresAtTurn=0;
	});

	var HotSnapshot=Function.extend(Object, function () {
		var _=this(HotSnapshot);
		HotSnapshot=_[HotSnapshot];

		function HotSnapshot(key, value, remainingTurns) {
			_['base'].apply(this, arguments);
			this.Key=key;
			this.Value=value;
			this.RemainingTurns=remainingTurns;
		}

		_['public'].Key='';
		_['public'].Value=null;
		_['public'].RemainingTurns=0;
	});

	var DeadEnd=Function.extend(Object, function () {
		var _=this(DeadEnd);
		DeadEnd=_[DeadEnd];

		function DeadEnd(approach, reason, turn) {
			_['base'].apply(this, arguments);
			this.Approach=approach;
			this.Reason=reason;
			this.Turn=turn;
		}

		_['public'].Approach='';
		_['public'].Reason='';
		_['public'].Turn=0;
	});

	var Invocation=Function.extend(Object, function () {
		var _=this(Invocation);
		Invocation=_[Invocation];

		function Invocation(methodName, result, failed) {
			_['base'].apply(this, arguments);
			this.MethodName=methodName;
			this.Result=result;
			this.Failed=failed;
		}

		_['public'].MethodName='';
		_['public'].Result='';
		_['public'].Failed=false;
	});

	var LongTermSnapshot=Function.extend(Object, function () {
		var _=this(LongTermSnapshot);
		LongTermSnapshot=_[LongTermSnapshot];

		function LongTermSnapshot(facts, milestones, deadEnds) {
			_['base'].apply(this, arguments);
			this.Facts=facts;
			this.Milestones=milestones;
			this.DeadEnds=deadEnds;
		}

		_['public'].Facts=null;
		_['public'].Milestones=null;
		_['public'].DeadEnds=null;
	});

	var Snapshot=Function.extend(Object, function () {
		var _=this(Snapshot);
		Snapshot=_[Snapshot];

		function Snapshot(turn, directive, longTerm, hot, contextPolicy, trace) {
			_['base'].apply(this, arguments);
			this.Turn=turn;
			this.SelfDirective=directive;
			this.LongTerm=longTerm;
			this.Hot=hot;
			this.ContextPolicy=contextPolicy;
			this.Trace=trace;
		}

		_['public'].Turn=0;
		_['public'].SelfDirective='';
		_['public'].LongTerm=null;
		_['public'].Hot=null;
		_['public'].ContextPolicy=null;
		_['public'].Trace=null;
	});
});
